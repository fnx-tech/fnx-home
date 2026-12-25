import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COPY_LONGEST_SIDE,
  canRememberFolder,
  FOLDER_ACCESS_EVENT,
  FolderAccessError,
  fitSize,
  getFolderInfo,
  hasFolderAccess,
  isImageName,
  listFolderImages,
  listFolders,
  pickFolder,
  removeFolder,
  requestFolderAccess,
} from './folderArea';

async function pickedFolder(options: { files?: File[] } = {}) {
  const result = await pickFolder(options);
  return result.status === 'picked' ? result.folder : undefined;
}

const blobOf = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;
const created = new Map<string, Blob>();

// A real directory handle survives IndexedDB's copy; a mock with methods does not. The mock stays in a table and only a token is stored.
const mockHandles = new Map<string, unknown>();
const realPut = IDBObjectStore.prototype.put;
const realGet = IDBObjectStore.prototype.get;
function installHandleTable() {
  IDBObjectStore.prototype.put = function put(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    const record = value as { handle?: unknown };
    if (record?.handle) {
      mockHandles.set(String(key), record.handle);
      return realPut.call(this, { ...record, handle: { token: String(key) } }, key);
    }
    return realPut.call(this, value, key);
  };
  IDBObjectStore.prototype.get = function get(this: IDBObjectStore, key: IDBValidKey | IDBKeyRange) {
    const request = realGet.call(this, key);
    let stored: unknown;
    Object.defineProperty(request, 'result', {
      get() {
        const record = stored as { handle?: { token: string } } | undefined;
        return record?.handle?.token ? { ...record, handle: mockHandles.get(record.handle.token) } : stored;
      },
      set(next) {
        stored = next;
      },
    });
    return request;
  };
}

interface MockFile {
  name: string;
  kind: 'file';
  getFile: () => Promise<File>;
}
const fileEntry = (name: string): MockFile => ({ name, kind: 'file', getFile: async () => new File(['x'], name, { type: 'image/png' }) });

function mockDirectory(names: string[], permission: PermissionState = 'granted') {
  const state = { names, permission };
  return {
    state,
    handle: {
      kind: 'directory' as const,
      name: 'Holiday',
      async *values() {
        for (const name of state.names) yield name.endsWith('/') ? { name, kind: 'directory' } : fileEntry(name);
      },
      queryPermission: vi.fn(async () => state.permission),
      requestPermission: vi.fn(async () => {
        state.permission = 'granted';
        return state.permission;
      }),
    },
  };
}

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    const url = `blob:test/${++n}`;
    created.set(url, blob as Blob);
    return url;
  });
  installHandleTable();
});
afterEach(() => {
  created.clear();
  mockHandles.clear();
  IDBObjectStore.prototype.put = realPut;
  IDBObjectStore.prototype.get = realGet;
  vi.unstubAllGlobals();
});

describe('folder helpers', () => {
  it('knows the picture names it can show', () => {
    expect(['a.JPG', 'b.jpeg', 'c.png', 'd.webp', 'e.avif'].every(isImageName)).toBe(true);
    expect(['a.gif', 'b.txt', 'png'].some(isImageName)).toBe(false);
  });

  it('fits the longest side without enlarging', () => {
    expect(fitSize(5120, 2560)).toEqual({ width: COPY_LONGEST_SIDE, height: 1280 });
    expect(fitSize(1000, 4000, 2000)).toEqual({ width: 500, height: 2000 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('a remembered folder', () => {
  it('is offered only where the browser has the directory picker', () => {
    expect(canRememberFolder()).toBe(false);
    vi.stubGlobal('showDirectoryPicker', vi.fn());
    expect(canRememberFolder()).toBe(true);
  });

  it('is picked, counted by its pictures only, and listed in name order', async () => {
    const dir = mockDirectory(['b10.png', 'b2.jpg', 'notes.txt', 'sub/', 'a.webp']);
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => dir.handle),
    );
    const folder = await pickedFolder();
    expect(folder).toMatchObject({ kind: 'handle', name: 'Holiday', count: 4 - 1 });
    const urls = await listFolderImages(folder?.id ?? '');
    expect(urls).toHaveLength(3);
    expect(urls.map((url) => (created.get(url) as File).name)).toEqual(['a.webp', 'b2.jpg', 'b10.png']);
  });

  it('shows pictures added to the folder on the next listing', async () => {
    const dir = mockDirectory(['a.png']);
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => dir.handle),
    );
    const folder = await pickedFolder();
    dir.state.names.push('b.png');
    expect(await listFolderImages(folder?.id ?? '')).toHaveLength(2);
    expect((await getFolderInfo(folder?.id ?? ''))?.count).toBe(2);
  });

  it('reports cancel, refusal, an empty folder and a failure as different results', async () => {
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => {
        throw new DOMException('cancelled', 'AbortError');
      }),
    );
    expect(await pickFolder()).toEqual({ status: 'cancelled' });
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => mockDirectory(['notes.txt']).handle),
    );
    expect(await pickFolder()).toEqual({ status: 'empty' });
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => {
        throw new DOMException('no', 'SecurityError');
      }),
    );
    expect(await pickFolder()).toEqual({ status: 'denied' });
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => {
        throw new Error('boom');
      }),
    );
    expect(await pickFolder()).toEqual({ status: 'failed' });
  });

  it('keeps nothing when storing the remembered folder fails', async () => {
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => mockDirectory(['a.png']).handle),
    );
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(await pickFolder()).toEqual({ status: 'failed' });
    put.mockRestore();
  });

  it('answers a refused or failing permission request without rejecting', async () => {
    const dir = mockDirectory(['a.png']);
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => dir.handle),
    );
    const id = (await pickedFolder())?.id ?? '';
    const heard = vi.fn();
    globalThis.addEventListener(FOLDER_ACCESS_EVENT, heard);
    dir.handle.requestPermission.mockResolvedValueOnce('denied' as never);
    expect(await requestFolderAccess(id)).toBe('denied');
    dir.handle.requestPermission.mockRejectedValueOnce(new DOMException('no activation', 'SecurityError'));
    expect(await requestFolderAccess(id)).toBe('failed');
    expect(await requestFolderAccess('nope')).toBe('failed');
    globalThis.removeEventListener(FOLDER_ACCESS_EVENT, heard);
    expect(heard).not.toHaveBeenCalled();
  });

  it('asks for permission again after a new visit, and lists once it is granted', async () => {
    const dir = mockDirectory(['a.png']);
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => dir.handle),
    );
    const folder = await pickedFolder();
    const id = folder?.id ?? '';
    dir.state.permission = 'prompt';
    expect(await hasFolderAccess(id)).toBe(false);
    await expect(listFolderImages(id)).rejects.toMatchObject({ reason: 'permission' });
    await expect(listFolderImages(id)).rejects.toBeInstanceOf(FolderAccessError);
    const heard = vi.fn();
    globalThis.addEventListener(FOLDER_ACCESS_EVENT, heard);
    expect(await requestFolderAccess(id)).toBe('granted');
    globalThis.removeEventListener(FOLDER_ACCESS_EVENT, heard);
    expect(heard).toHaveBeenCalledOnce();
    expect(await listFolderImages(id)).toHaveLength(1);
  });

  it('reports a missing folder', async () => {
    await expect(listFolderImages('nope')).rejects.toMatchObject({ reason: 'missing' });
    expect(await getFolderInfo('nope')).toBeUndefined();
    expect(await hasFolderAccess('nope')).toBe(false);
  });

  it('forgets the folder', async () => {
    const dir = mockDirectory(['a.png']);
    vi.stubGlobal(
      'showDirectoryPicker',
      vi.fn(async () => dir.handle),
    );
    const id = (await pickedFolder())?.id ?? '';
    await removeFolder(id);
    expect(await getFolderInfo(id)).toBeUndefined();
    await expect(removeFolder('nope')).resolves.toBeUndefined();
  });
});

describe('a copied folder', () => {
  const picture = (name: string, path = `Trip/${name}`) => {
    const file = new File(['x'], name, { type: 'image/jpeg' });
    Object.defineProperty(file, 'webkitRelativePath', { value: path });
    return file;
  };

  function mockCanvas(widthOf: (name: string) => number, failFor = '') {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (file: File) => {
        if (file.name === failFor) throw new Error('not a picture');
        return { width: widthOf(file.name), height: 1000, close: vi.fn() };
      }),
    );
    const context = { drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(blobOf('small', type)));
    return context;
  }

  it('downscales each picture to fit the screen and keeps only the copies', async () => {
    const context = mockCanvas((name) => (name === 'big.jpg' ? 6400 : 1200));
    const folder = await pickedFolder({ files: [picture('notes.txt'), picture('big.jpg'), picture('small.png')] });
    expect(folder).toMatchObject({ kind: 'copied', name: 'Trip', count: 2 });
    expect(context.drawImage.mock.calls[0]?.slice(3)).toEqual([COPY_LONGEST_SIDE, 400]);
    expect(context.drawImage.mock.calls[1]?.slice(3)).toEqual([1200, 1000]);
    const urls = await listFolderImages(folder?.id ?? '');
    expect(urls).toHaveLength(2);
    expect(created.get(urls[0] ?? '')?.type).toBe('image/webp');
  });

  it('falls back to JPEG where WebP is not offered', async () => {
    mockCanvas(() => 800);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
      callback(blobOf('small', type === 'image/webp' ? 'image/png' : type)),
    );
    const folder = await pickedFolder({ files: [picture('a.png')] });
    const urls = await listFolderImages(folder?.id ?? '');
    expect(created.get(urls[0] ?? '')?.type).toBe('image/jpeg');
  });

  it('skips a picture that cannot be read, and returns nothing when none can', async () => {
    mockCanvas(() => 800, 'bad.png');
    expect((await pickedFolder({ files: [picture('bad.png'), picture('ok.png')] }))?.count).toBe(1);
    expect(await pickFolder({ files: [picture('bad.png')] })).toEqual({ status: 'empty' });
  });

  it('deletes the copies when the folder is removed', async () => {
    mockCanvas(() => 800);
    const filesHeld = async () => {
      const database = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('fnx-files');
        request.onsuccess = () => resolve(request.result);
      });
      const total = await new Promise<number>((resolve) => {
        const request = database.transaction('files').objectStore('files').count();
        request.onsuccess = () => resolve(request.result);
      });
      database.close();
      return total;
    };
    const before = await filesHeld();
    const folder = await pickedFolder({ files: [picture('a.png'), picture('b.png')] });
    const id = folder?.id ?? '';
    expect(await filesHeld()).toBe(before + 2);
    await removeFolder(id);
    expect(await filesHeld()).toBe(before);
    expect(await listFolderImages(id).catch((error: FolderAccessError) => error.reason)).toBe('missing');
  });
  const filesInArea = async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('fnx-files');
      request.onsuccess = () => resolve(request.result);
    });
    const total = await new Promise<number>((resolve) => {
      const request = database.transaction('files').objectStore('files').count();
      request.onsuccess = () => resolve(request.result);
    });
    database.close();
    return total;
  };

  it('removes the copies already stored when a later copy fails', async () => {
    mockCanvas(() => 800);
    const before = await filesInArea();
    const realPutFile = IDBObjectStore.prototype.put;
    let calls = 0;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (this.name === 'files' && ++calls === 3) throw new DOMException('full', 'QuotaExceededError');
      return realPutFile.call(this, value, key);
    });
    const result = await pickFolder({ files: [picture('a.png'), picture('b.png'), picture('c.png')] });
    put.mockRestore();
    expect(result).toEqual({ status: 'failed' });
    expect(await filesInArea()).toBe(before);
  });

  it('removes the copies when the folder record cannot be written', async () => {
    mockCanvas(() => 800);
    const before = await filesInArea();
    const realPutRecord = IDBObjectStore.prototype.put;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (this.name === 'folders') throw new DOMException('full', 'QuotaExceededError');
      return realPutRecord.call(this, value, key);
    });
    expect(await pickFolder({ files: [picture('a.png'), picture('b.png')] })).toEqual({ status: 'failed' });
    put.mockRestore();
    expect(await filesInArea()).toBe(before);
  });

  it('makes no picture URL when one copy cannot be read', async () => {
    mockCanvas(() => 800);
    const folder = await pickedFolder({ files: [picture('a.png'), picture('b.png')] });
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke;
    const realGetFile = IDBObjectStore.prototype.get;
    let reads = 0;
    const get = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (
      this: IDBObjectStore,
      key: IDBValidKey | IDBKeyRange,
    ) {
      if (this.name === 'files' && ++reads === 2) throw new DOMException('broken', 'UnknownError');
      return realGetFile.call(this, key);
    });
    await expect(listFolderImages(folder?.id ?? '')).rejects.toBeDefined();
    get.mockRestore();
    // URLs are made only after every copy was read, so there is nothing to revoke
    expect(revoke).not.toHaveBeenCalled();
  });

  it('keeps the record when a copy cannot be deleted, so a retry finishes the job', async () => {
    mockCanvas(() => 800);
    const before = await filesInArea();
    const folder = await pickedFolder({ files: [picture('a.png'), picture('b.png')] });
    const id = folder?.id ?? '';
    const del = vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementationOnce(() => {
      throw new DOMException('blocked', 'InvalidStateError');
    });
    await expect(removeFolder(id)).rejects.toBeDefined();
    del.mockRestore();
    expect((await getFolderInfo(id))?.count).toBe(2);
    await removeFolder(id);
    expect(await getFolderInfo(id)).toBeUndefined();
    expect(await filesInArea()).toBe(before);
  });

  it('lists each folder with its own pictures, reading ids and records in one transaction', async () => {
    mockCanvas(() => 800);
    const one = await pickedFolder({ files: [picture('a.png')] });
    const two = await pickedFolder({ files: [picture('b.png'), picture('c.png')] });
    const open = vi.spyOn(IDBDatabase.prototype, 'transaction');
    const listed = await listFolders();
    expect(open).toHaveBeenCalledTimes(1);
    const sizes = Object.fromEntries(listed.map((folder) => [folder.id, folder.fileIds.length]));
    expect(sizes[one?.id ?? '']).toBe(1);
    expect(sizes[two?.id ?? '']).toBe(2);
  });
});
