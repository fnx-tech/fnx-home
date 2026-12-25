/** The file area of the device store: Blobs the visitor picked (a picture, a video) kept in the browser's IndexedDB. The only code that touches IndexedDB. */

const DATABASE = 'fnx-files';
const STORE = 'files';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('File storage is not available here.'));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('The file area could not be opened.'));
  });
}

/** Runs one request inside one transaction and closes the database after it. */
async function run<T>(mode: IDBTransactionMode, action: (files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('The file area failed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The file area failed.'));
    });
  } finally {
    database.close();
  }
}

/** Keeps the file on the device and returns its id. Rejects when the browser refuses (storage full or blocked). */
export async function putFile(blob: Blob): Promise<string> {
  const id = crypto.randomUUID();
  await run('readwrite', (files) => files.put(blob, id));
  return id;
}

/** An object URL for the stored file, or undefined when there is none under that id. The caller revokes it with `URL.revokeObjectURL`. */
export async function getFileUrl(id: string): Promise<string | undefined> {
  const blob = await run<Blob | undefined>('readonly', (files) => files.get(id));
  return blob === undefined ? undefined : URL.createObjectURL(blob);
}

/** Object URLs for the stored files, in the order of `ids` (undefined for an id with no file), read in one connection and one transaction. Nothing is made if the read fails, so no URL is left to revoke. */
export async function getFileUrls(ids: readonly string[]): Promise<(string | undefined)[]> {
  if (ids.length === 0) return [];
  const database = await openDatabase();
  try {
    const blobs = await new Promise<(Blob | undefined)[]>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readonly');
      const files = transaction.objectStore(STORE);
      const requests = ids.map((id) => files.get(id) as IDBRequest<Blob | undefined>);
      transaction.oncomplete = () => resolve(requests.map((request) => request.result));
      transaction.onerror = () => reject(transaction.error ?? new Error('The file area failed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The file area failed.'));
    });
    return blobs.map((blob) => (blob === undefined ? undefined : URL.createObjectURL(blob)));
  } finally {
    database.close();
  }
}

/** The ids of every stored file, for backups. */
export async function listFileIds(): Promise<string[]> {
  const keys = await run<IDBValidKey[]>('readonly', (files) => files.getAllKeys());
  return keys.filter((key): key is string => typeof key === 'string');
}

/** The stored file itself, or undefined when there is none under that id. */
export function getFileBlob(id: string): Promise<Blob | undefined> {
  return run<Blob | undefined>('readonly', (files) => files.get(id));
}

/** Keeps the file under an id it already had (a restored backup). Replaces what is stored under that id. */
export async function putFileAs(id: string, blob: Blob): Promise<void> {
  await run('readwrite', (files) => files.put(blob, id));
}

/** Deletes the file. Nothing happens when the id is unknown. */
export async function removeFile(id: string): Promise<void> {
  await run('readwrite', (files) => files.delete(id));
}
