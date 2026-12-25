import { TIMEOUT_MS } from '../server/config';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { getFileBlob, putFile, removeFile } from '../store/fileArea';
import { WIDGETS_BASE } from './client';
import { matchesFingerprint } from './fingerprint';
import rules from './rules.json';

/** Which kept file holds which widget version: `{ "<id>@<version>": "<file id>" }`. Store widgets only; a private widget's file id is in its card's options. */
export const FILES_KEY = 'widgets.files';
export const FILES_VERSION = 1;

/** The file area's three calls the keeper uses; tests pass a memory one. */
export interface FileArea {
  put: (blob: Blob) => Promise<string>;
  get: (id: string) => Promise<Blob | undefined>;
  remove: (id: string) => Promise<void>;
}

const browserFiles: FileArea = { put: putFile, get: getFileBlob, remove: removeFile };

export interface KeeperDeps {
  fetcher?: typeof fetch;
  store?: DeviceStore;
  files?: FileArea;
  base?: string;
  online?: () => boolean;
  timeoutMs?: number;
  /** Stops a download in progress; it then ends as `download`. */
  signal?: AbortSignal;
}

/**
 * Why a file was not kept: no connection, the download failed, the hosting does not allow the homepage to read it (`blocked`),
 * the bytes do not match the fingerprint, or the device refused to keep them.
 */
export type KeepFailure = 'offline' | 'download' | 'blocked' | 'fingerprint' | 'storage';

/** The most a download may weigh uncompressed: the widgets rulebook's one raw-file cap. */
export const DOWNLOAD_LIMIT_BYTES: number = rules.limits.rawFileBytes;

export type DownloadResult = { ok: true; bytes: ArrayBuffer } | { ok: false; reason: 'offline' | 'download' | 'blocked' | 'tooLarge' };
export type KeepResult = { ok: true; fileId: string } | { ok: false; reason: KeepFailure };

/** What the store lists for one version of a widget. */
export interface KeepRequest {
  id: string;
  version: string;
  /** `<id>/<version>.js` under the store's address. */
  file: string;
  sha256: string;
}

const recordKey = (id: string, version: string) => `${id}@${version}`;

function readRecord(store: DeviceStore): Record<string, string> {
  const found = store.read<Record<string, string>>(FILES_KEY, { version: FILES_VERSION });
  return found && typeof found === 'object' ? found : {};
}

/** The ids of every file the store's widgets use, so a backup leaves them out. */
export function keptStoreFileIds(store: DeviceStore = deviceStore): string[] {
  return Object.values(readRecord(store)).filter((id): id is string => typeof id === 'string');
}

/** The body's bytes, or undefined once it passes the limit; the rest of an over-long body is never read. */
async function readLimited(response: Response, limit: number): Promise<ArrayBuffer | undefined> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) {
    await response.body?.cancel().catch(() => undefined);
    return undefined;
  }
  if (!response.body) {
    const whole = await response.arrayBuffer();
    return whole.byteLength > limit ? undefined : whole;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes.buffer;
}

/**
 * Downloads one file with a plain CORS read: no cookies, no referrer. A refused read and a lost connection look the same to the
 * browser, so on a failure while online the same address is asked again without reading the answer: an answer that arrives means
 * the hosting is there but does not allow `https://fnx.tools` (`blocked`); no answer at all is a network that is down (`offline`)
 * even when the browser says it is online.
 */
export async function downloadBytes(
  address: string,
  { fetcher, online = () => navigator.onLine, timeoutMs = TIMEOUT_MS * 4, signal }: KeeperDeps = {},
): Promise<DownloadResult> {
  const send = fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const stop = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', stop);
  try {
    const response = await send(address, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, reason: 'download' };
    const bytes = await readLimited(response, DOWNLOAD_LIMIT_BYTES);
    return bytes ? { ok: true, bytes } : { ok: false, reason: 'tooLarge' };
  } catch (error) {
    if (controller.signal.aborted) return { ok: false, reason: 'download' };
    if (!online()) return { ok: false, reason: 'offline' };
    if (!(error instanceof TypeError)) return { ok: false, reason: 'download' };
    try {
      await send(address, {
        method: 'GET',
        mode: 'no-cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      return { ok: false, reason: 'blocked' };
    } catch {
      return { ok: false, reason: controller.signal.aborted ? 'download' : 'offline' };
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/**
 * Downloads a store widget's file, checks its fingerprint against the one `store.json` lists, and only then keeps it and
 * records it under the widget id and version. Nothing is kept on any failure.
 */
export async function fetchAndKeep(request: KeepRequest, deps: KeeperDeps = {}): Promise<KeepResult> {
  const { store = deviceStore, files = browserFiles, base = WIDGETS_BASE } = deps;
  const downloaded = await downloadBytes(new URL(request.file, base).href, deps);
  if (!downloaded.ok) return { ok: false, reason: downloaded.reason === 'tooLarge' ? 'download' : downloaded.reason };
  if (!(await matchesFingerprint(downloaded.bytes, request.sha256))) return { ok: false, reason: 'fingerprint' };

  let fileId: string;
  try {
    fileId = await files.put(new Blob([downloaded.bytes], { type: 'text/javascript' }));
  } catch {
    return { ok: false, reason: 'storage' };
  }
  const key = recordKey(request.id, request.version);
  // Another tab may have kept this version while this one downloaded: both copies passed the same fingerprint, so the recorded one stays and the new one goes.
  const recorded = readRecord(store)[key];
  if (recorded && recorded !== fileId && (await files.get(recorded).catch(() => undefined))) {
    await files.remove(fileId).catch(() => undefined);
    return { ok: true, fileId: recorded };
  }
  const before = readRecord(store);
  if (!store.write(FILES_KEY, { ...before, [key]: fileId }, FILES_VERSION)) {
    await files.remove(fileId).catch(() => undefined);
    return { ok: false, reason: 'storage' };
  }
  // The record is read and written with no await between, so concurrent keeps cannot drop each other's entries; a file it replaces is no longer listed anywhere.
  const replaced = before[key];
  if (replaced && replaced !== fileId) await files.remove(replaced).catch(() => undefined);
  return { ok: true, fileId };
}

/** The kept file of a widget version, or undefined when none is recorded or the browser has cleared it. */
export async function readKeptFile(
  id: string,
  version: string,
  { store = deviceStore, files = browserFiles }: KeeperDeps = {},
): Promise<Blob | undefined> {
  const fileId = readRecord(store)[recordKey(id, version)];
  if (!fileId) return undefined;
  return files.get(fileId).catch(() => undefined);
}

/** The kept file when it is there, else a new download that is checked and kept (the browser may clear the file area). */
export async function ensureKept(request: KeepRequest, deps: KeeperDeps = {}): Promise<KeepResult> {
  const { store = deviceStore } = deps;
  const fileId = readRecord(store)[recordKey(request.id, request.version)];
  if (fileId && (await readKeptFile(request.id, request.version, deps))) return { ok: true, fileId };
  return fetchAndKeep(request, deps);
}

/**
 * Deletes the kept file of one version and its record. Called once the card's options point at the newer file, never before:
 * the old file keeps the widget working until then.
 */
export async function forgetFile(
  id: string,
  version: string,
  { store = deviceStore, files = browserFiles }: KeeperDeps = {},
): Promise<void> {
  const record = readRecord(store);
  const key = recordKey(id, version);
  const fileId = record[key];
  if (!fileId) return;
  const rest = Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
  store.write(FILES_KEY, rest, FILES_VERSION);
  await files.remove(fileId).catch(() => undefined);
}
