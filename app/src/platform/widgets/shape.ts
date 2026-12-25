// Checks for the shape of what comes from outside the page: `store.json`, a widget's `widget.json` and the frame's messages.
// Each takes anything and gives the typed value or null; nothing throws, and a bad entry in a list is dropped alone.

import { isListOf, isRecord, isText } from '../server/shape';
import { plainHttpsOrigin } from './frameDocument';
import messages from './messages.json';
import {
  FRAME_MESSAGE,
  type HostMessage,
  type OutsideAddress,
  SETTINGS_LIMIT_BYTES,
  type Store,
  type StoreEntry,
  type StoreVersion,
  type StoreWidget,
  type WidgetInfo,
  type WidgetMessage,
  type WidgetSize,
  type WidgetStorage,
  type Withdrawn,
} from './types';

const ID = /^[a-z0-9-]{1,40}$/;
const OWNER = /^[A-Za-z0-9-]{1,39}$/;
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const FINGERPRINT = /^[0-9a-f]{64}$/;
const SIZE_KEY = /^[1-9][0-9]*x[1-9][0-9]*$/;
const STORAGE: readonly WidgetStorage[] = ['none', 'fenix', 'own'];

const CSS_VARIABLES: readonly string[] = messages.cssVariables.map((variable) => variable.name);

const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
const isOwner = (value: unknown): value is string => typeof value === 'string' && OWNER.test(value);
const isVersion = (value: unknown): value is string => typeof value === 'string' && VERSION.test(value);
const isWholeNumber = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);

const isHttpsAddress = (value: unknown): value is string => plainHttpsOrigin(value) !== null;

function readNames(raw: unknown) {
  if (!isRecord(raw) || !isText(raw.en) || !isText(raw.ar)) return null;
  return { en: raw.en, ar: raw.ar };
}

function readSizes(raw: unknown): WidgetSize[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 3) return null;
  const sizes: WidgetSize[] = [];
  for (const item of raw) {
    if (!isRecord(item) || !isWholeNumber(item.w) || !isWholeNumber(item.h)) return null;
    if (item.w < 1 || item.w > 20 || item.h < 1) return null;
    if (sizes.some((size) => size.w === item.w && size.h === item.h)) return null;
    sizes.push({ w: item.w, h: item.h });
  }
  return sizes;
}

function readOutside(raw: unknown): OutsideAddress[] | null {
  if (!Array.isArray(raw)) return null;
  const list: OutsideAddress[] = [];
  for (const item of raw) {
    if (!isRecord(item) || !isHttpsAddress(item.address) || !isText(item.when)) return null;
    const reason = readNames(item.reason);
    if (!reason) return null;
    list.push({ address: item.address, reason, when: item.when });
  }
  return list;
}

function readStoreVersion(raw: unknown): StoreVersion | null {
  if (!isRecord(raw) || !isVersion(raw.version) || !isText(raw.file) || !isText(raw.icon)) return null;
  if (typeof raw.sha256 !== 'string' || !FINGERPRINT.test(raw.sha256)) return null;
  return { version: raw.version, file: raw.file, icon: raw.icon, sha256: raw.sha256 };
}

function readStoreEntry(raw: unknown): StoreEntry | null {
  const version = readStoreVersion(raw);
  if (!version || !isRecord(raw) || !isText(raw.author)) return null;
  const name = readNames(raw.name);
  const sizes = readSizes(raw.sizes);
  const outside = readOutside(raw.outside);
  return name && sizes && outside ? { ...version, name, author: raw.author, sizes, outside } : null;
}

/** A widget's `widget.json`; null when any field the homepage reads is missing or wrong. Unknown fields are ignored. */
export function readWidgetInfo(raw: unknown): WidgetInfo | null {
  if (!isRecord(raw) || !isId(raw.id) || !isText(raw.author) || !isText(raw.entry) || !isVersion(raw.version)) return null;
  if (typeof raw.storage !== 'string' || !STORAGE.includes(raw.storage as WidgetStorage)) return null;
  const name = readNames(raw.name);
  const sizes = readSizes(raw.sizes);
  const outside = readOutside(raw.outside);
  if (!name || !sizes || !outside) return null;
  if (raw.react !== undefined && typeof raw.react !== 'boolean') return null;
  // Storage at its own address must be one of the declared addresses, so at least one is declared.
  if (raw.storage === 'own' && outside.length === 0) return null;
  return {
    id: raw.id,
    name,
    author: raw.author,
    sizes,
    outside,
    storage: raw.storage as WidgetStorage,
    version: raw.version,
    entry: raw.entry,
    ...(raw.react === undefined ? {} : { react: raw.react }),
  };
}

function readStoreWidget(raw: unknown): StoreWidget | null {
  if (!isRecord(raw) || !isId(raw.id) || !isOwner(raw.owner)) return null;
  const beta = readStoreEntry(raw.beta);
  const stable = raw.stable === null || raw.stable === undefined ? null : readStoreEntry(raw.stable);
  if (!beta || (raw.stable !== null && raw.stable !== undefined && !stable)) return null;
  const versions = readEach(raw.versions, readStoreVersion);
  return versions.length > 0 ? { id: raw.id, owner: raw.owner, beta, stable, versions } : null;
}

function readWithdrawn(raw: unknown): Withdrawn | null {
  if (!isRecord(raw) || !isId(raw.id) || !isText(raw.reason)) return null;
  if (raw.version === undefined) return { id: raw.id, reason: raw.reason };
  return isVersion(raw.version) ? { id: raw.id, version: raw.version, reason: raw.reason } : null;
}

function readCollection(raw: unknown) {
  if (!isRecord(raw) || !isId(raw.id) || !isListOf(isId)(raw.widgets)) return null;
  const name = readNames(raw.name);
  return name ? { id: raw.id, name, widgets: raw.widgets as string[] } : null;
}

function readEach<T>(raw: unknown, read: (item: unknown) => T | null): T[] {
  return Array.isArray(raw) ? raw.map(read).filter((item): item is T => item !== null) : [];
}

/** `store.json`; null when the whole file is not a version 1 store. A bad entry in a list is dropped, the rest stays. */
export function readStore(raw: unknown): Store | null {
  if (!isRecord(raw) || raw.storeVersion !== 1 || !Array.isArray(raw.widgets)) return null;
  return {
    storeVersion: 1,
    widgets: readEach(raw.widgets, readStoreWidget),
    withdraw: readEach(raw.withdraw, readWithdrawn),
    collections: readEach(raw.collections, readCollection),
  };
}

/** True when `source` is the one window the message may come from. A sealed frame's origin is the text "null" for every frame, so only the window tells them apart. */
export function isFromWindow(source: unknown, expected: unknown): boolean {
  return source !== null && source !== undefined && source === expected;
}

/** True when a settings object fits the limit of a "save my settings" message. */
export function isWithinSettingsLimit(settings: unknown): boolean {
  try {
    return new TextEncoder().encode(JSON.stringify(settings)).length <= SETTINGS_LIMIT_BYTES;
  } catch {
    return false;
  }
}

/** True when a message has exactly these keys. */
const hasOnly = (raw: Record<string, unknown>, keys: readonly string[]) => {
  const own = Object.keys(raw);
  return own.length === keys.length && keys.every((key) => key in raw);
};

/** What a widget says to the frame: "ready" and "save my settings". Any other kind, or any extra field, gives null. */
export function readWidgetMessage(raw: unknown): WidgetMessage | null {
  if (!isRecord(raw)) return null;
  if (raw.type === FRAME_MESSAGE.ready) return hasOnly(raw, ['type']) ? { type: FRAME_MESSAGE.ready } : null;
  if (raw.type === FRAME_MESSAGE.save) {
    if (!hasOnly(raw, ['type', 'settings']) || !isRecord(raw.settings)) return null;
    return { type: FRAME_MESSAGE.save, settings: raw.settings };
  }
  return null;
}

/** What the homepage says to the frame: settings, size, language and theme. Any other kind, or any extra field, gives null. */
export function readHostMessage(raw: unknown): HostMessage | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case FRAME_MESSAGE.settings:
      return hasOnly(raw, ['type', 'settings']) && isRecord(raw.settings) ? { type: FRAME_MESSAGE.settings, settings: raw.settings } : null;
    case FRAME_MESSAGE.size:
      if (!hasOnly(raw, ['type', 'size', 'w', 'h']) || typeof raw.size !== 'string' || !SIZE_KEY.test(raw.size)) return null;
      if (!isWholeNumber(raw.w) || !isWholeNumber(raw.h) || raw.w < 1 || raw.h < 1 || raw.size !== `${raw.w}x${raw.h}`) return null;
      return { type: FRAME_MESSAGE.size, size: raw.size, w: raw.w, h: raw.h };
    case FRAME_MESSAGE.language:
      if (!hasOnly(raw, ['type', 'code', 'direction'])) return null;
      if ((raw.code !== 'en' && raw.code !== 'ar') || (raw.direction !== 'ltr' && raw.direction !== 'rtl')) return null;
      return { type: FRAME_MESSAGE.language, code: raw.code, direction: raw.direction };
    case FRAME_MESSAGE.theme: {
      if (!hasOnly(raw, ['type', 'mode', 'variables']) || (raw.mode !== 'light' && raw.mode !== 'dark')) return null;
      const variables = raw.variables;
      if (!isRecord(variables)) return null;
      const entries = Object.entries(variables);
      if (!entries.every(([name, value]) => CSS_VARIABLES.includes(name) && typeof value === 'string')) return null;
      return { type: FRAME_MESSAGE.theme, mode: raw.mode, variables: variables as Record<string, string> };
    }
    default:
      return null;
  }
}
