import { isRecord } from '../server/shape';
import { putFile } from '../store/fileArea';
import { downloadBytes, type KeeperDeps, type KeepFailure } from './fileKeeper';
import { readWidgetInfo } from './shape';
import type { WidgetInfo, WidgetWords, WidgetWordsFile } from './types';

/** The most a private widget's file may weigh compressed. */
export const PRIVATE_LIMIT_BYTES = 500_000;

/** The built file's first line: `/*! fnx-widget <json> *\/`, the widget.json fields plus `words: { en, ar }` on one line. */
const INFO_LINE = /^\/\*! fnx-widget (.+) \*\/\r?\n/;

export type PrivateFailure = KeepFailure | 'tooLarge' | 'noInfo' | 'notHttps';

export type PrivateResult =
  | { ok: true; fileId: string; info: WidgetInfo; words: WidgetWords; source: 'file' | 'link' }
  | { ok: false; reason: PrivateFailure };

export interface PrivateDeps extends KeeperDeps {
  /** Keeps the bytes in the file area; defaults to `putFile`. */
  put?: (blob: Blob) => Promise<string>;
}

/**
 * The widget's own info and words from the first line of its file, or null when the line is missing, its info does not pass
 * `readWidgetInfo`, or `words` lacks an object for either language (built-file.schema.json requires both).
 */
export function readEmbeddedWidget(source: string): { info: WidgetInfo; words: WidgetWords } | null {
  const line = INFO_LINE.exec(source);
  if (!line) return null;
  try {
    const raw: unknown = JSON.parse(line[1] ?? '');
    const info = readWidgetInfo(raw);
    if (!info) return null;
    if (!isRecord(raw) || !isRecord(raw.words) || !isRecord(raw.words.en) || !isRecord(raw.words.ar)) return null;
    return { info, words: { en: raw.words.en as WidgetWordsFile, ar: raw.words.ar as WidgetWordsFile } };
  } catch {
    return null;
  }
}

/** The widget's own info from the first line of its file; null as `readEmbeddedWidget`. */
export const readEmbeddedInfo = (source: string): WidgetInfo | null => readEmbeddedWidget(source)?.info ?? null;

/** The size after gzip where the browser can compress; the raw size where it cannot, which only refuses more. */
async function compressedSize(bytes: ArrayBuffer): Promise<number> {
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return (await new Response(stream).arrayBuffer()).byteLength;
  } catch {
    return bytes.byteLength;
  }
}

/** Checks the file's size and info, then keeps it. Nothing is kept on a refusal. */
async function keepPrivate(bytes: ArrayBuffer, source: 'file' | 'link', put: (blob: Blob) => Promise<string>): Promise<PrivateResult> {
  if ((await compressedSize(bytes)) > PRIVATE_LIMIT_BYTES) return { ok: false, reason: 'tooLarge' };
  const widget = readEmbeddedWidget(new TextDecoder().decode(bytes));
  if (!widget) return { ok: false, reason: 'noInfo' };
  try {
    return { ok: true, fileId: await put(new Blob([bytes], { type: 'text/javascript' })), info: widget.info, words: widget.words, source };
  } catch {
    return { ok: false, reason: 'storage' };
  }
}

/** Adds a widget from a file the visitor picked. */
export async function addPrivateFromFile(file: Blob, { put = putFile }: PrivateDeps = {}): Promise<PrivateResult> {
  return keepPrivate(await file.arrayBuffer(), 'file', put);
}

/**
 * Adds a widget from a link, read once by the homepage. `blocked` means the address answers but does not allow the homepage to
 * read it: the visitor is told to download the file and use Add from file.
 */
export async function addPrivateFromLink(address: string, deps: PrivateDeps = {}): Promise<PrivateResult> {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return { ok: false, reason: 'notHttps' };
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'notHttps' };
  const downloaded = await downloadBytes(url.href, deps);
  if (!downloaded.ok) return downloaded;
  return keepPrivate(downloaded.bytes, 'link', deps.put ?? putFile);
}
