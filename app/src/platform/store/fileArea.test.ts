import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFileUrl, putFile, removeFile } from './fileArea';

// jsdom has no object URLs, and its Blob does not survive fake-indexeddb's copy; Node's Blob does, as the browser's does.
const blobOf = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;
const created = new Map<string, Blob>();
beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    const url = `blob:test/${++n}`;
    created.set(url, blob as Blob);
    return url;
  });
});
afterEach(() => created.clear());

describe('the file area', () => {
  it('keeps a file and gives back an object URL for the same bytes', async () => {
    const id = await putFile(blobOf('hello', 'text/plain'));
    const url = await getFileUrl(id);
    expect(url).toMatch(/^blob:/);
    const blob = created.get(url ?? '');
    expect(blob?.size).toBe(5);
    expect(blob?.type).toBe('text/plain');
  });

  it('gives each file its own id', async () => {
    const a = await putFile(blobOf('a'));
    const b = await putFile(blobOf('b'));
    expect(a).not.toBe(b);
  });

  it('has nothing under an unknown id', async () => {
    expect(await getFileUrl('nope')).toBeUndefined();
  });

  it('removes a file, and removing an unknown id is harmless', async () => {
    const id = await putFile(blobOf('x'));
    await removeFile(id);
    expect(await getFileUrl(id)).toBeUndefined();
    await expect(removeFile('nope')).resolves.toBeUndefined();
  });

  it('keeps the files in one database fnx-files with one object store', async () => {
    await putFile(blobOf('x'));
    const databases = await indexedDB.databases();
    expect(databases.map((d) => d.name)).toContain('fnx-files');
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('fnx-files');
      request.onsuccess = () => resolve(request.result);
    });
    expect(Array.from(database.objectStoreNames)).toEqual(['files']);
    database.close();
  });
});
