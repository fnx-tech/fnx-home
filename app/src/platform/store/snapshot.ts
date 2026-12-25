/** A snapshot of everything the device store keeps, as one file the visitor can save and bring back (export and import, cloud backup). */

import { FILES_KEY, keptStoreFileIds } from '../widgets/fileKeeper';
import { readEmbeddedWidget } from '../widgets/privateWidget';
import { deviceStore } from './appDeviceStore';
import type { DeviceStore, StoreUpgrade } from './DeviceStore';
import { getFileBlob, listFileIds, putFileAs } from './fileArea';
import { listFolders, putCopiedFolder } from './folderArea';

/** The most a snapshot may weigh: 25 MB, the cloud backup's quota too. */
export const BACKUP_LIMIT = 25 * 1024 * 1024;

/** The keys left out of an export unless the visitor asks for private items: where they are. */
export const PRIVATE_KEYS: readonly string[] = ['place.location'];

/** The cards' last fetched answers: each is fetched again, and the internet card's holds the visitor's address and request headers. */
export const FETCHED_ANSWER_KEYS: readonly string[] = [
  'card.internet-view.data',
  'card.weather.data',
  'card.prices.data',
  'card.from-fenix.data',
];

/** The keys no snapshot ever holds: the cloud sign-in token, the random visitor number, the extension-counted flag and the copy counter stay on their device, and so do the fetched answers. */
export const NEVER_EXPORTED_KEYS: readonly string[] = [
  'backup.token',
  'privacy.visitor',
  'privacy.extension',
  'grid.copy-count',
  ...FETCHED_ANSWER_KEYS,
];

/** The keys the app itself writes and a restore may put back. `widgets.files` (kept store code) and `widgets.store` (the list, fetched again) are not here. */
export const RESTORABLE_KEYS: readonly string[] = [
  'welcome.done',
  'home.offer',
  'visitor.invite',
  'tools.favorites',
  'place.location',
  'grid.hidden',
  'grid.copies',
  'grid.density',
  'grid.homes',
  'widgets.beta',
  'widgets.checked',
  'card.from-fenix.seen',
  'card.search.provider',
  'card.favorites.dialog-view',
  'card.weather.place',
  'look.brand-overrides',
  'look.background',
  'look.mode',
  'look.style',
  'language',
  'sky',
  'privacy.usage',
];

const CARD_KEY = /^card\.[a-z0-9][a-z0-9-]{0,59}\.(options|surface)$/;

/** True for a key the app owns: the list above or a card copy's options and surface. */
export function isRestorableKey(key: string): boolean {
  return RESTORABLE_KEYS.includes(key) || CARD_KEY.test(key);
}

export const SNAPSHOT_FORMAT = 'fnx-settings';
/** Raise it when the shape of the snapshot file changes; a file with a higher number is refused. */
export const SNAPSHOT_VERSION = 1;

const KEY_SHAPE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** One store value as it was written: its version, the time and the value. */
export interface SnapshotValue {
  key: string;
  v: number;
  t: number;
  d: unknown;
}

export interface SnapshotFile {
  id: string;
  type: string;
  /** The file's bytes in base64. */
  data: string;
}

/** A folder of copied pictures; the pictures themselves are in `files`. */
export interface SnapshotFolder {
  id: string;
  name: string;
  fileIds: string[];
}

/** A remembered folder: the browser's handle cannot leave the device, so the visitor picks it again. */
export interface SnapshotRememberedFolder {
  id: string;
  name: string;
}

export interface Snapshot {
  format: typeof SNAPSHOT_FORMAT;
  version: number;
  createdAt: string;
  includesFiles: boolean;
  includesPrivate: boolean;
  values: SnapshotValue[];
  files: SnapshotFile[];
  folders: SnapshotFolder[];
  /** Always listed, with or without files, because stored values still point at them. */
  rememberedFolders: SnapshotRememberedFolder[];
}

export interface ExportOptions {
  includeFiles?: boolean;
  includePrivate?: boolean;
}

export interface ExportDeps {
  /** Defaults to the app's store. */
  store?: DeviceStore;
  now?: () => Date;
}

export interface ExportResult {
  snapshot: Snapshot;
  /** The file's text, ready to save. */
  text: string;
  /** The size of `text` in bytes. */
  bytes: number;
  /** True when `bytes` passes `BACKUP_LIMIT`. */
  overLimit: boolean;
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(text);
}

function fromBase64(data: string): Uint8Array {
  const text = atob(data);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) bytes[index] = text.charCodeAt(index);
  return bytes;
}

function readValue(store: DeviceStore, key: string): SnapshotValue | undefined {
  const raw = store.readRaw(key);
  if (raw === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const { v, t, d } = parsed as Record<string, unknown>;
    return typeof v === 'number' && typeof t === 'number' ? { key, v, t, d } : undefined;
  } catch {
    // Text that is not a store value is left out, as the store reads it as absent.
    return undefined;
  }
}

/** Reads everything the store keeps into a snapshot: values with their versions, and with `includeFiles` the files and copied folders. */
export async function exportSnapshot(
  { includeFiles = false, includePrivate = false }: ExportOptions = {},
  { store = deviceStore, now = () => new Date() }: ExportDeps = {},
): Promise<ExportResult> {
  const values = store
    .keys()
    .filter((key) => !NEVER_EXPORTED_KEYS.includes(key) && (includePrivate || !PRIVATE_KEYS.includes(key)))
    .sort()
    .flatMap((key) => readValue(store, key) ?? []);

  // Where the browser keeps no files (IndexedDB blocked), the values are still saved.
  const folders = await listFolders().catch(() => []);
  const files: SnapshotFile[] = [];
  if (includeFiles) {
    // A store widget's file downloads again from the store, so it stays out of the backup.
    const storeFiles = new Set(keptStoreFileIds(store));
    for (const id of (await listFileIds().catch(() => [])).filter((id) => !storeFiles.has(id)).sort()) {
      const blob = await getFileBlob(id);
      if (blob) files.push({ id, type: blob.type, data: toBase64(new Uint8Array(await blob.arrayBuffer())) });
    }
  }

  const snapshot: Snapshot = {
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    createdAt: now().toISOString(),
    includesFiles: includeFiles,
    includesPrivate: includePrivate,
    values,
    files,
    folders: includeFiles
      ? folders.filter((folder) => folder.kind === 'copied').map(({ id, name, fileIds }) => ({ id, name, fileIds }))
      : [],
    rememberedFolders: folders.filter((folder) => folder.kind === 'handle').map(({ id, name }) => ({ id, name })),
  };
  const text = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(text).length;
  return { snapshot, text, bytes, overLimit: bytes > BACKUP_LIMIT };
}

/** The name an export is saved under: `fnx-settings-2026-10-22.json`. */
export function snapshotFileName(date: Date = new Date()): string {
  return `fnx-settings-${date.toISOString().slice(0, 10)}.json`;
}

/** How a value in a file compares with what the device holds now. */
export type SnapshotChange = 'added' | 'changed' | 'same';

export interface SnapshotPreview {
  snapshot: Snapshot;
  /** The size of the file in bytes. */
  bytes: number;
  values: { key: string; change: SnapshotChange }[];
  fileCount: number;
  folderCount: number;
  rememberedFolders: SnapshotRememberedFolder[];
}

export type ReadFailure = 'unreadable' | 'not-a-snapshot' | 'newer-version' | 'broken';
export type ReadResult = ({ ok: true } & SnapshotPreview) | { ok: false; reason: ReadFailure };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';

function parseSnapshot(parsed: unknown): Snapshot | ReadFailure {
  if (!isRecord(parsed) || parsed.format !== SNAPSHOT_FORMAT) return 'not-a-snapshot';
  if (typeof parsed.version !== 'number' || !Number.isInteger(parsed.version) || parsed.version < 1) return 'broken';
  if (parsed.version > SNAPSHOT_VERSION) return 'newer-version';
  const { values, files, folders, rememberedFolders } = parsed;
  if (!Array.isArray(values) || !Array.isArray(files) || !Array.isArray(folders) || !Array.isArray(rememberedFolders)) return 'broken';

  const keptValues: SnapshotValue[] = [];
  const seen = new Set<string>();
  for (const item of values) {
    if (!isRecord(item) || !isString(item.key) || !KEY_SHAPE.test(item.key)) return 'broken';
    if (typeof item.v !== 'number' || !Number.isInteger(item.v) || item.v < 1 || typeof item.t !== 'number') return 'broken';
    if (seen.has(item.key)) return 'broken';
    seen.add(item.key);
    if (!NEVER_EXPORTED_KEYS.includes(item.key)) keptValues.push({ key: item.key, v: item.v, t: item.t, d: item.d });
  }
  const keptFiles: SnapshotFile[] = [];
  for (const item of files) {
    if (!isRecord(item) || !isString(item.id) || item.id === '' || !isString(item.type) || !isString(item.data)) return 'broken';
    if (!BASE64.test(item.data) || item.data.length % 4 !== 0) return 'broken';
    keptFiles.push({ id: item.id, type: item.type, data: item.data });
  }
  const keptFolders: SnapshotFolder[] = [];
  for (const item of folders) {
    if (!isRecord(item) || !isString(item.id) || !isString(item.name) || !Array.isArray(item.fileIds)) return 'broken';
    if (!item.fileIds.every(isString)) return 'broken';
    keptFolders.push({ id: item.id, name: item.name, fileIds: item.fileIds as string[] });
  }
  const keptRemembered: SnapshotRememberedFolder[] = [];
  for (const item of rememberedFolders) {
    if (!isRecord(item) || !isString(item.id) || !isString(item.name)) return 'broken';
    keptRemembered.push({ id: item.id, name: item.name });
  }
  return {
    format: SNAPSHOT_FORMAT,
    version: parsed.version,
    createdAt: isString(parsed.createdAt) ? parsed.createdAt : '',
    includesFiles: parsed.includesFiles === true,
    includesPrivate: parsed.includesPrivate === true,
    values: keptValues,
    files: keptFiles,
    folders: keptFolders,
    rememberedFolders: keptRemembered,
  };
}

/** What a file the visitor picked would do, or why it is refused. Changes nothing. `source` is the file's text or a `File`. */
export async function readSnapshot(
  source: string | { text: () => Promise<string> },
  { store = deviceStore }: { store?: DeviceStore } = {},
): Promise<ReadResult> {
  let text: string;
  try {
    text = typeof source === 'string' ? source : await source.text();
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-a-snapshot' };
  }
  const snapshot = parseSnapshot(parsed);
  if (typeof snapshot === 'string') return { ok: false, reason: snapshot };

  const values = snapshot.values.map(({ key, v, d }) => {
    const current = readValue(store, key);
    const change: SnapshotChange = !current
      ? 'added'
      : current.v === v && JSON.stringify(current.d) === JSON.stringify(d)
        ? 'same'
        : 'changed';
    return { key, change };
  });
  return {
    ok: true,
    snapshot,
    bytes: new TextEncoder().encode(text).length,
    values,
    fileCount: snapshot.files.length,
    folderCount: snapshot.folders.length,
    rememberedFolders: snapshot.rememberedFolders,
  };
}

const CARD_OPTIONS_KEY = /^card\.[a-z0-9][a-z0-9-]{0,59}\.options$/;
const STORE_FILE = /^[a-z0-9-]{1,40}\/(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.js$/;

/**
 * A store widget's options name the file to download and its fingerprint. A restored file may only name the store's own
 * `<id>/<version>.js`; any other address, and any device file id, is cleared so the card downloads the widget again or shows it missing.
 */
function withoutStoreCode(d: unknown): unknown {
  if (!isRecord(d) || d.from !== 'store') return d;
  const own = isString(d.file) && STORE_FILE.test(d.file) && d.file === `${String(d.id)}/${String(d.version)}.js`;
  return own ? { ...d, fileId: '' } : { ...d, file: '', sha256: '', fileId: '' };
}

/**
 * A private widget's (from a file or a link) frame is allowed the addresses in its `info.outside`, which the card keeps beside the
 * file. Whatever `info` the settings file gives is dropped and rebuilt from the widget file now on the device, the way adding a
 * private widget reads it. A card whose file is missing or unreadable loses its file id and its `info`, as store code is cleared.
 */
async function withRebuiltInfo(d: unknown): Promise<unknown> {
  if (!isRecord(d) || d.from === 'store' || !isString(d.fileId) || d.fileId === '') return d;
  const blob = await getFileBlob(d.fileId).catch(() => undefined);
  const widget = blob ? readEmbeddedWidget(await blob.text().catch(() => '')) : null;
  if (!widget) return { ...d, fileId: '', info: null };
  const { name, author, sizes, outside } = widget.info;
  return { ...d, info: { name, author, sizes, outside } };
}

/** What the reader of a key expects: a value saved under an older version goes through `upgrade`, and is dropped without one. */
export interface KeyRule {
  version: number;
  upgrade?: StoreUpgrade<unknown>;
}

export interface RestoreDeps {
  store?: DeviceStore;
  /** The versions of the keys the caller knows. A key with no rule is put back as it was written, and its reader applies its own version rules on the next read. */
  rules?: Readonly<Record<string, KeyRule>>;
  /** Which keys a file may set; defaults to the app's own keys. */
  allowed?: (key: string) => boolean;
}

export interface RestoreResult {
  values: number;
  files: number;
  folders: number;
  /** Keys whose old value could not be brought up to date, so they were left out. */
  dropped: string[];
  /** Keys the app does not own, left out of the file's values. */
  refused: string[];
}

/** Puts a validated snapshot back: files and folders first, then the values, each through its key's version rules. Values the device holds that the snapshot lacks stay. */
export async function restoreSnapshot(
  snapshot: Snapshot,
  { store = deviceStore, rules = {}, allowed = isRestorableKey }: RestoreDeps = {},
): Promise<RestoreResult> {
  // A file may not replace a kept store file: that code is fetched again and checked against its fingerprint.
  const keptStore = new Set(keptStoreFileIds(store));
  // A file already on the device keeps its content: ids are random, so one id with different content is a forged or stale copy, and the device's file is the one the visitor may still be using.
  const onDevice = new Set(await listFileIds().catch(() => []));
  let files = 0;
  // The pictures go in first, so no value ever points at a file that is not there yet.
  for (const file of snapshot.files) {
    if (keptStore.has(file.id) || onDevice.has(file.id)) continue;
    files++;
    await putFileAs(file.id, new Blob([fromBase64(file.data) as BlobPart], { type: file.type }));
  }
  for (const folder of snapshot.folders) await putCopiedFolder(folder.id, folder.name, folder.fileIds);

  const dropped: string[] = [];
  const refused: string[] = [];
  let values = 0;
  for (const item of snapshot.values) {
    if (NEVER_EXPORTED_KEYS.includes(item.key) || item.key === FILES_KEY) continue;
    if (!allowed(item.key)) {
      refused.push(item.key);
      continue;
    }
    const rule = rules[item.key];
    let { v, d } = item;
    if (rule && v < rule.version) {
      if (!rule.upgrade) {
        dropped.push(item.key);
        continue;
      }
      try {
        d = rule.upgrade(d, v);
        v = rule.version;
      } catch {
        dropped.push(item.key);
        continue;
      }
    }
    if (CARD_OPTIONS_KEY.test(item.key)) d = await withRebuiltInfo(withoutStoreCode(d));
    if (store.writeRaw(item.key, JSON.stringify({ v, t: item.t, d }))) values++;
  }
  return { values, files, folders: snapshot.folders.length, dropped, refused };
}
