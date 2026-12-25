import { announcementsFixture } from './fixtures/announcements';
import { codeSentFixture, sessionFixture, snapshotFileFixture, snapshotListFixture, snapshotSavedFixture } from './fixtures/backup';
import { pageInfoFixture } from './fixtures/pageInfo';
import { pricesFixture } from './fixtures/prices';
import { okFixture } from './fixtures/usage';
import { visitorFixture } from './fixtures/visitor';
import { isDay, isIsoTime, isListOf, isNumber, isOptional, isRecord, isText, isWebAddress, type Shape } from './shape';
import type {
  Announcements,
  BackupCodeSent,
  BackupSession,
  Ok,
  PageInfo,
  Prices,
  SnapshotFile,
  SnapshotInfo,
  SnapshotList,
  SnapshotSaved,
  Visitor,
} from './types';

const MINUTE = 60_000;

/** What a call sends: a query string, a JSON body, path parts, the sign-in token (backup only). */
export interface ServerRequest {
  query?: Record<string, string>;
  body?: unknown;
  params?: Record<string, string>;
  token?: string;
  /** Lets the request finish after the page is left; for a send nobody waits for. */
  keepalive?: boolean;
}

/** One endpoint of `contracts/server.md`: where it is, how long its answer is good, how to read it, and its fixture answer. */
export interface Endpoint<T> {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Relative to the base address; a `:name` part is filled from `request.params`. */
  path: string;
  /** The answer's `version`; also the store version of a kept answer. */
  version: number;
  /** How long the server says an answer is good, in milliseconds; the default for `getCached`. */
  maxAge: number;
  isAnswer: Shape<T>;
  /** The answer used while the base address is unset. */
  fixture: (request: ServerRequest) => unknown;
}

function isLocalized(value: unknown): boolean {
  return isRecord(value) && isText(value.en) && Object.values(value).every((x) => typeof x === 'string');
}

const isSource = (x: unknown): boolean => isRecord(x) && isText(x.name) && isWebAddress(x.url);
const isPoint = (x: unknown): boolean => isRecord(x) && isNumber(x.t) && isNumber(x.v);

const isPrices: Shape<Prices> = (raw): raw is Prices => {
  if (!isRecord(raw) || raw.version !== 1 || !isIsoTime(raw.updatedAt)) return false;
  const { dollar, gold, coins, history } = raw;
  const isNumberOrAbsent = (x: unknown) => isOptional(x, isNumber);
  if (
    dollar !== undefined &&
    (!isRecord(dollar) ||
      !isNumber(dollar.iqdPer100) ||
      !isNumber(dollar.change24h) ||
      !isListOf(isSource)(dollar.sources) ||
      !isOptional(dollar.postedAt, isIsoTime))
  )
    return false;
  if (
    gold !== undefined &&
    (!isRecord(gold) ||
      !isNumberOrAbsent(gold.k21) ||
      !isNumberOrAbsent(gold.k18) ||
      !isNumberOrAbsent(gold.change24h) ||
      !isListOf(isSource)(gold.sources) ||
      !isOptional(gold.postedAt, isIsoTime))
  )
    return false;
  const isCoin = (x: unknown) =>
    isRecord(x) && isText(x.id) && isText(x.symbol) && isText(x.name) && isNumber(x.usd) && isNumber(x.change24h);
  if (!isListOf(isCoin)(coins) || coins.length > 3) return false;
  if (dollar === undefined && gold === undefined && coins.length === 0) return false;
  if (!isRecord(history) || !isListOf(isPoint)(history.dollar) || !isRecord(history.coins)) return false;
  return Object.values(history.coins).every(isListOf(isPoint)) && isSource(raw.coinSource);
};

const isHeader = (x: unknown): boolean => isRecord(x) && isText(x.name) && typeof x.value === 'string';

const isVisitor: Shape<Visitor> = (raw): raw is Visitor =>
  isRecord(raw) &&
  raw.version === 1 &&
  isText(raw.ip) &&
  (raw.ipVersion === 4 || raw.ipVersion === 6) &&
  isOptional(raw.country, isText) &&
  isOptional(raw.city, isText) &&
  isOptional(raw.provider, isText) &&
  isListOf(isHeader)(raw.headers) &&
  isText(raw.credit);

const isPageInfo: Shape<PageInfo> = (raw): raw is PageInfo =>
  isRecord(raw) && raw.version === 1 && isWebAddress(raw.url) && isOptional(raw.title, isText) && isOptional(raw.icon, isWebAddress);

const isAnnouncementItem = (x: unknown): boolean =>
  isRecord(x) &&
  isText(x.id) &&
  isDay(x.date) &&
  isLocalized(x.title) &&
  isLocalized(x.body) &&
  isOptional(x.link, isWebAddress) &&
  isOptional(x.endDate, isDay) &&
  (x.pinned === undefined || typeof x.pinned === 'boolean');

const isAnnouncements: Shape<Announcements> = (raw): raw is Announcements =>
  isRecord(raw) && raw.version === 1 && isListOf(isAnnouncementItem)(raw.items);

const isOk: Shape<Ok> = (raw): raw is Ok => isRecord(raw) && raw.version === 1 && raw.ok === true;

const isCodeSent: Shape<BackupCodeSent> = (raw): raw is BackupCodeSent =>
  isRecord(raw) && raw.version === 1 && raw.ok === true && isNumber(raw.expiresInSeconds);

const isSession: Shape<BackupSession> = (raw): raw is BackupSession =>
  isRecord(raw) &&
  raw.version === 1 &&
  isText(raw.token) &&
  isIsoTime(raw.expiresAt) &&
  isNumber(raw.quotaBytes) &&
  isNumber(raw.usedBytes);

const isSnapshotInfo = (x: unknown): x is SnapshotInfo => isRecord(x) && isText(x.id) && isIsoTime(x.createdAt) && isNumber(x.bytes);

const isSnapshotList: Shape<SnapshotList> = (raw): raw is SnapshotList =>
  isRecord(raw) && raw.version === 1 && isListOf(isSnapshotInfo)(raw.snapshots) && isNumber(raw.usedBytes) && isNumber(raw.quotaBytes);

const isSnapshotSaved: Shape<SnapshotSaved> = (raw): raw is SnapshotSaved =>
  isRecord(raw) && raw.version === 1 && isSnapshotInfo(raw.snapshot) && isNumber(raw.usedBytes);

const isSnapshotFile: Shape<SnapshotFile> = (raw): raw is SnapshotFile => isRecord(raw) && raw.version === 1 && isRecord(raw.snapshot);

function endpoint<T>(definition: Endpoint<T>): Endpoint<T> {
  return definition;
}

/** Every endpoint of `contracts/server.md`. */
export const ENDPOINTS = {
  prices: endpoint<Prices>({
    id: 'prices',
    method: 'GET',
    path: '/prices',
    version: 1,
    maxAge: 15 * MINUTE,
    isAnswer: isPrices,
    fixture: () => pricesFixture,
  }),
  visitor: endpoint<Visitor>({
    id: 'visitor',
    method: 'GET',
    path: '/visitor',
    version: 1,
    maxAge: 0,
    isAnswer: isVisitor,
    fixture: () => visitorFixture,
  }),
  pageInfo: endpoint<PageInfo>({
    id: 'page-info',
    method: 'GET',
    path: '/page-info',
    version: 1,
    maxAge: 24 * 60 * MINUTE,
    isAnswer: isPageInfo,
    fixture: ({ query }) => pageInfoFixture(query?.url ?? 'https://example.com/'),
  }),
  announcements: endpoint<Announcements>({
    id: 'announcements',
    method: 'GET',
    path: '/announcements',
    version: 1,
    maxAge: 60 * MINUTE,
    isAnswer: isAnnouncements,
    fixture: () => announcementsFixture,
  }),
  usage: endpoint<Ok>({
    id: 'usage',
    method: 'POST',
    path: '/usage',
    version: 1,
    maxAge: 0,
    isAnswer: isOk,
    fixture: () => okFixture,
  }),
  backupCode: endpoint<BackupCodeSent>({
    id: 'backup/code',
    method: 'POST',
    path: '/backup/code',
    version: 1,
    maxAge: 0,
    isAnswer: isCodeSent,
    fixture: () => codeSentFixture,
  }),
  backupSession: endpoint<BackupSession>({
    id: 'backup/session',
    method: 'POST',
    path: '/backup/session',
    version: 1,
    maxAge: 0,
    isAnswer: isSession,
    fixture: () => sessionFixture,
  }),
  backupList: endpoint<SnapshotList>({
    id: 'backup/snapshots',
    method: 'GET',
    path: '/backup/snapshots',
    version: 1,
    maxAge: 0,
    isAnswer: isSnapshotList,
    fixture: () => snapshotListFixture,
  }),
  backupUpload: endpoint<SnapshotSaved>({
    id: 'backup/snapshots (put)',
    method: 'PUT',
    path: '/backup/snapshots',
    version: 1,
    maxAge: 0,
    isAnswer: isSnapshotSaved,
    fixture: () => snapshotSavedFixture,
  }),
  backupDownload: endpoint<SnapshotFile>({
    id: 'backup/snapshots/:id',
    method: 'GET',
    path: '/backup/snapshots/:id',
    version: 1,
    maxAge: 0,
    isAnswer: isSnapshotFile,
    fixture: () => snapshotFileFixture,
  }),
  backupDelete: endpoint<Ok>({
    id: 'backup/snapshots/:id (delete)',
    method: 'DELETE',
    path: '/backup/snapshots/:id',
    version: 1,
    maxAge: 0,
    isAnswer: isOk,
    fixture: () => okFixture,
  }),
  accountDelete: endpoint<Ok>({
    id: 'backup/account',
    method: 'DELETE',
    path: '/backup/account',
    version: 1,
    maxAge: 0,
    isAnswer: isOk,
    fixture: () => okFixture,
  }),
} as const;
