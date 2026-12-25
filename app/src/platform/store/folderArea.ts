/** The folder area of the device store: a folder of pictures the visitor chose, kept as a remembered folder (Chrome, Edge) or as downscaled copies (everywhere else). */
import { getFileUrls, putFile, removeFile } from './fileArea';

const DATABASE = 'fnx-folders';
const STORE = 'folders';
/** The longest side of a copied picture, in pixels: enough for a full-screen background. */
export const COPY_LONGEST_SIDE = 2560;
const COPY_QUALITY = 0.85;
/** Fired on `globalThis` when the visitor allows access to a remembered folder. */
export const FOLDER_ACCESS_EVENT = 'fnx-folder-access';
const IMAGE_EXTENSION = /\.(jpe?g|png|webp|avif)$/i;

export type FolderKind = 'handle' | 'copied';

export interface FolderInfo {
  id: string;
  kind: FolderKind;
  name: string;
  /** How many pictures the folder holds now. */
  count: number;
}

/** Why a folder's pictures could not be listed: the browser wants the visitor to allow access again, or the folder is gone. */
export class FolderAccessError extends Error {
  constructor(readonly reason: 'permission' | 'missing') {
    super(reason === 'permission' ? 'The browser needs permission to read the folder.' : 'The folder is not there any more.');
  }
}

// The File System Access API is not in every TypeScript lib, so only the parts used here are described.
interface FileEntryLike {
  kind: 'file' | 'directory';
  name: string;
  getFile?: () => Promise<File>;
}
interface DirectoryHandleLike {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<FileEntryLike>;
  queryPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>;
}
interface FolderRecord {
  kind: FolderKind;
  name: string;
  handle?: DirectoryHandleLike;
  /** Ids of the copies in the file area, in name order. */
  fileIds?: string[];
}

type DirectoryPicker = (options?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
const directoryPicker = (): DirectoryPicker | undefined => (globalThis as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;

/** True where the browser can remember a folder (the File System Access API). */
export function canRememberFolder(): boolean {
  return typeof directoryPicker() === 'function';
}

/** True for a file name the engines can show. */
export function isImageName(name: string): boolean {
  return IMAGE_EXTENSION.test(name);
}

/** The size of a picture fitted so its longest side is at most `longest`; never enlarges. */
export function fitSize(width: number, height: number, longest: number = COPY_LONGEST_SIDE): { width: number; height: number } {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Folder storage is not available here.'));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('The folder area could not be opened.'));
  });
}

/** One transaction: `action` starts its requests and returns a function that reads their results once the transaction has completed. */
async function transact<T>(mode: IDBTransactionMode, action: (folders: IDBObjectStore) => () => T): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const result = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(result());
      transaction.onerror = () => reject(transaction.error ?? new Error('The folder area failed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The folder area failed.'));
    });
  } finally {
    database.close();
  }
}

const run = <T>(mode: IDBTransactionMode, action: (folders: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  transact(mode, (folders) => {
    const request = action(folders);
    return () => request.result;
  });

const readRecord = (id: string) => run<FolderRecord | undefined>('readonly', (folders) => folders.get(id));
const writeRecord = (id: string, record: FolderRecord) => run('readwrite', (folders) => folders.put(record, id));
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });

async function imageEntries(handle: DirectoryHandleLike): Promise<FileEntryLike[]> {
  const found: FileEntryLike[] = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file' && isImageName(entry.name)) found.push(entry);
  }
  return found.sort(byName);
}

/** Draws the picture at most `COPY_LONGEST_SIDE` px on its longest side and encodes it as WebP, or JPEG where WebP is not offered. Undefined when the file cannot be decoded. */
export async function downscaleImage(file: Blob): Promise<Blob | undefined> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return undefined;
  }
  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.drawImage(bitmap, 0, 0, width, height);
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, COPY_QUALITY));
      if (blob && blob.type === type) return blob;
    }
    return undefined;
  } finally {
    bitmap.close?.();
  }
}

/** What a folder pick came to: a folder, or one of the three reasons there is none. The visitor reads each differently. */
export type PickResult =
  | { status: 'picked'; folder: FolderInfo }
  /** The visitor closed the picker. */
  | { status: 'cancelled' }
  /** The browser refused to open or read the folder. */
  | { status: 'denied' }
  /** The folder holds no pictures the engines can show. */
  | { status: 'empty' }
  /** Storage was full or blocked, or something else broke. Nothing was kept. */
  | { status: 'failed' };

/** What asking for access again came to. */
export type AccessResult = 'granted' | 'denied' | 'failed';

const isDomError = (error: unknown, names: string[]): boolean => error instanceof DOMException && names.includes(error.name);

/** Downscales and stores the pictures. On any failure the copies already stored are removed, so nothing is left behind. */
async function copyPictures(files: File[], id: string): Promise<PickResult> {
  const pictures = files.filter((file) => isImageName(file.name)).sort(byName);
  const fileIds: string[] = [];
  try {
    for (const picture of pictures) {
      const copy = await downscaleImage(picture);
      if (copy) fileIds.push(await putFile(copy));
    }
    if (fileIds.length === 0) return { status: 'empty' };
    const name = files[0]?.webkitRelativePath.split('/')[0] || 'folder';
    await writeRecord(id, { kind: 'copied', name, fileIds });
    return { status: 'picked', folder: { id, kind: 'copied', name, count: fileIds.length } };
  } catch {
    await Promise.allSettled(fileIds.map((fileId) => removeFile(fileId)));
    return { status: 'failed' };
  }
}

/**
 * Lets the visitor choose a folder. With `files` (from a `webkitdirectory` input) the pictures are downscaled and copied into the file area;
 * without, the browser's folder picker opens and the folder is remembered. Never rejects: the result says whether a folder was picked, the visitor
 * cancelled, the browser refused, the folder held no pictures, or storing it failed. A failed pick leaves nothing stored.
 */
export async function pickFolder(options: { files?: File[] } = {}): Promise<PickResult> {
  const id = crypto.randomUUID();
  if (options.files) return copyPictures(options.files, id);
  const picker = directoryPicker();
  if (!picker) return { status: 'failed' };
  let handle: DirectoryHandleLike;
  try {
    handle = await picker({ mode: 'read' });
  } catch (error) {
    if (isDomError(error, ['AbortError'])) return { status: 'cancelled' };
    if (isDomError(error, ['NotAllowedError', 'SecurityError'])) return { status: 'denied' };
    return { status: 'failed' };
  }
  try {
    const count = (await imageEntries(handle)).length;
    if (count === 0) return { status: 'empty' };
    await writeRecord(id, { kind: 'handle', name: handle.name, handle });
    return { status: 'picked', folder: { id, kind: 'handle', name: handle.name, count } };
  } catch (error) {
    return { status: isDomError(error, ['NotAllowedError', 'SecurityError']) ? 'denied' : 'failed' };
  }
}

/** What the folder holds now (a remembered folder is read again, so new pictures count). Undefined when the folder is unknown; count 0 while a remembered folder needs permission. */
export async function getFolderInfo(id: string): Promise<FolderInfo | undefined> {
  const record = await readRecord(id);
  if (!record) return undefined;
  if (record.kind === 'copied') return { id, kind: 'copied', name: record.name, count: record.fileIds?.length ?? 0 };
  const handle = record.handle;
  if (!handle) return undefined;
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'read' })) !== 'granted')
    return { id, kind: 'handle', name: record.name, count: 0 };
  try {
    return { id, kind: 'handle', name: record.name, count: (await imageEntries(handle)).length };
  } catch (error) {
    // a folder deleted or locked since it was chosen holds no pictures now
    if (isDomError(error, ['NotFoundError', 'NotAllowedError'])) return { id, kind: 'handle', name: record.name, count: 0 };
    throw error;
  }
}

/** True when the folder can be read now. Copied folders always can; an unknown folder cannot. */
export async function hasFolderAccess(id: string): Promise<boolean> {
  const record = await readRecord(id);
  if (!record) return false;
  if (record.kind !== 'handle' || !record.handle?.queryPermission) return true;
  return (await record.handle.queryPermission({ mode: 'read' })) === 'granted';
}

/** Asks the browser for read access again. Call it from a click. Never rejects: 'denied' when the visitor refuses, 'failed' when the browser could not ask (the click's permission ran out, the folder is gone). */
export async function requestFolderAccess(id: string): Promise<AccessResult> {
  try {
    const record = await readRecord(id);
    if (!record) return 'failed';
    if (record.kind !== 'handle' || !record.handle?.requestPermission) return 'granted';
    if ((await record.handle.requestPermission({ mode: 'read' })) !== 'granted') return 'denied';
  } catch (error) {
    return isDomError(error, ['NotAllowedError']) ? 'denied' : 'failed';
  }
  // Settings and the background layer are separate components; this tells the layer to list the folder again.
  globalThis.dispatchEvent(new Event(FOLDER_ACCESS_EVENT));
  return 'granted';
}

/** Object URLs of the folder's pictures, in name order. The caller revokes each with `URL.revokeObjectURL`. Rejects with `FolderAccessError`. */
export async function listFolderImages(id: string): Promise<string[]> {
  const record = await readRecord(id);
  if (!record) throw new FolderAccessError('missing');
  if (record.kind === 'copied') {
    const urls = await getFileUrls(record.fileIds ?? []);
    return urls.filter((url): url is string => url !== undefined);
  }
  const handle = record.handle;
  if (!handle) throw new FolderAccessError('missing');
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'read' })) !== 'granted') throw new FolderAccessError('permission');
  try {
    const entries = await imageEntries(handle);
    const files = await Promise.all(entries.map((entry) => entry.getFile?.()));
    return files.filter((file): file is File => file !== undefined).map((file) => URL.createObjectURL(file));
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'NotAllowedError')) {
      throw new FolderAccessError(error.name === 'NotFoundError' ? 'missing' : 'permission');
    }
    throw error;
  }
}

/** A folder as a backup sees it: copied folders carry the ids of their pictures; a remembered folder cannot be carried (the browser's handle stays on this device). */
export interface FolderSummary {
  id: string;
  kind: FolderKind;
  name: string;
  fileIds: string[];
}

/** Every folder kept, without any handle. */
export async function listFolders(): Promise<FolderSummary[]> {
  // One transaction: two reads could straddle another tab's write, and the ids and records are paired by position.
  const { keys, records } = await transact('readonly', (folders) => {
    const keysRequest = folders.getAllKeys();
    const recordsRequest = folders.getAll();
    return () => ({ keys: keysRequest.result as IDBValidKey[], records: recordsRequest.result as FolderRecord[] });
  });
  return keys.flatMap((key, index) => {
    const record = records[index];
    return typeof key === 'string' && record ? [{ id: key, kind: record.kind, name: record.name, fileIds: record.fileIds ?? [] }] : [];
  });
}

/** Keeps a copied folder under an id it already had (a restored backup); its pictures must already be in the file area. */
export async function putCopiedFolder(id: string, name: string, fileIds: string[]): Promise<void> {
  await writeRecord(id, { kind: 'copied', name, fileIds });
}

/** Forgets the folder and deletes its copies. Nothing happens when the id is unknown. Rejects, keeping the record, when a copy could not be deleted. */
export async function removeFolder(id: string): Promise<void> {
  const record = await readRecord(id);
  if (!record) return;
  const removals = await Promise.allSettled((record.fileIds ?? []).map((fileId) => removeFile(fileId)));
  // The record stays while a copy could not be deleted, so a later call can finish the job and no copy is orphaned.
  const failed = removals.find((entry) => entry.status === 'rejected');
  if (failed) throw (failed as PromiseRejectedResult).reason;
  await run('readwrite', (folders) => folders.delete(id));
}
