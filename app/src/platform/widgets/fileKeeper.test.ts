import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { getFileBlob, listFileIds, putFile } from '../store/fileArea';
import { exportSnapshot } from '../store/snapshot';
import {
  DOWNLOAD_LIMIT_BYTES,
  downloadBytes,
  ensureKept,
  FILES_KEY,
  type FileArea,
  fetchAndKeep,
  forgetFile,
  keptStoreFileIds,
  readKeptFile,
} from './fileKeeper';
import { sha256Hex } from './fingerprint';

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('fnx-files');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
});

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const fresh = () => createDeviceStore(createMemoryBackend());

function memoryFiles(): FileArea & { all: Map<string, Blob> } {
  const all = new Map<string, Blob>();
  let next = 0;
  return {
    all,
    put: async (blob) => {
      next += 1;
      all.set(`f${next}`, blob);
      return `f${next}`;
    },
    get: async (id) => all.get(id),
    remove: async (id) => void all.delete(id),
  };
}

async function request(id: string, version: string, text: string) {
  return { id, version, file: `${id}/${version}.js`, sha256: await sha256Hex(bytesOf(text)) };
}

describe('keeping a store widget file', () => {
  it('keeps a downloaded file only after its fingerprint matches, and records its id under widget id and version', async () => {
    const store = fresh();
    const files = memoryFiles();
    const fetcher = vi.fn(async () => new Response(bytesOf('code')));
    const wrong = await fetchAndKeep({ ...(await request('a', '1.0.0', 'other')) }, { store, files, fetcher });
    expect(wrong).toEqual({ ok: false, reason: 'fingerprint' });
    expect(files.all.size).toBe(0);
    expect(store.read(FILES_KEY, { version: 1 })).toBeUndefined();

    const kept = await fetchAndKeep(await request('a', '1.0.0', 'code'), { store, files, fetcher });
    expect(kept).toEqual({ ok: true, fileId: 'f1' });
    expect(store.read(FILES_KEY, { version: 1 })).toEqual({ 'a@1.0.0': 'f1' });
    expect((fetcher.mock.calls[0] as unknown as [string])[0]).toBe('https://fnx.tools/widgets/a/1.0.0.js');
  });

  it('a failed download, a CORS refusal and a full storage each end with their own message and keep nothing', async () => {
    const req = await request('a', '1.0.0', 'code');
    const files = memoryFiles();
    const store = fresh();

    const down = await fetchAndKeep(req, { store, files, online: () => true, fetcher: async () => new Response('x', { status: 404 }) });
    expect(down).toEqual({ ok: false, reason: 'download' });

    const offline = await fetchAndKeep(req, {
      store,
      files,
      online: () => false,
      fetcher: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(offline).toEqual({ ok: false, reason: 'offline' });

    // the read is refused, but the same address answers when its answer is not read
    const refused = await fetchAndKeep(req, {
      store,
      files,
      online: () => true,
      fetcher: (async (_address: string, init: RequestInit) => {
        if (init.mode === 'no-cors') return new Response(null);
        throw new TypeError('Failed to fetch');
      }) as typeof fetch,
    });
    expect(refused).toEqual({ ok: false, reason: 'blocked' });

    const gone = await fetchAndKeep(req, {
      store,
      files,
      online: () => true,
      fetcher: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(gone).toEqual({ ok: false, reason: 'offline' });

    const full = await fetchAndKeep(req, {
      store,
      files: { ...files, put: async () => Promise.reject(new Error('QuotaExceededError')) },
      fetcher: async () => new Response(bytesOf('code')),
    });
    expect(full).toEqual({ ok: false, reason: 'storage' });

    expect(files.all.size).toBe(0);
    expect(store.read(FILES_KEY, { version: 1 })).toBeUndefined();
  });

  it('deletes the file a record replaces, so a second keep of the same version leaves one file', async () => {
    const store = fresh();
    const files = memoryFiles();
    const req = await request('a', '1.0.0', 'code');
    const fetcher = async () => new Response(bytesOf('code'));
    const [one, two] = await Promise.all([fetchAndKeep(req, { store, files, fetcher }), fetchAndKeep(req, { store, files, fetcher })]);
    expect(one.ok && two.ok).toBe(true);
    expect(files.all.size).toBe(1);
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeDefined();
  });

  it('keeps the file already recorded for a version and deletes the new copy', async () => {
    const store = fresh();
    const files = memoryFiles();
    const req = await request('a', '1.0.0', 'code');
    const fetcher = async () => new Response(bytesOf('code'));
    const first = await fetchAndKeep(req, { store, files, fetcher });
    const second = await fetchAndKeep(req, { store, files, fetcher });
    expect(first.ok && second.ok && second.fileId === first.fileId).toBe(true);
    expect([...files.all.keys()]).toEqual([first.ok ? first.fileId : '']);
    expect(store.read<Record<string, string>>(FILES_KEY, { version: 1 })).toEqual({ 'a@1.0.0': first.ok ? first.fileId : '' });
  });

  it('concurrent keeps and forgets of different versions never drop each other', async () => {
    const store = fresh();
    const files = memoryFiles();
    const fetcher = async (address: RequestInfo | URL) => new Response(bytesOf(String(address).includes('b/') ? 'bee' : 'ay'));
    const a = await request('a', '1.0.0', 'ay');
    const b = await request('b', '1.0.0', 'bee');
    const c = await request('a', '2.0.0', 'ay');
    await fetchAndKeep(a, { store, files, fetcher });
    await Promise.all([
      fetchAndKeep(b, { store, files, fetcher }),
      fetchAndKeep(c, { store, files, fetcher }),
      forgetFile('a', '1.0.0', { store, files }),
    ]);
    expect(Object.keys(store.read<Record<string, string>>(FILES_KEY, { version: 1 }) ?? {}).sort()).toEqual(['a@2.0.0', 'b@1.0.0']);
  });

  it('stops reading a body that passes the limit, and does not read the rest', async () => {
    const chunk = new Uint8Array(DOWNLOAD_LIMIT_BYTES / 2 + 1);
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(chunk);
        if (pulled > 50) controller.close();
      },
    });
    const result = await downloadBytes('https://fnx.tools/widgets/a/1.0.0.js', { fetcher: async () => new Response(body) });
    expect(result).toEqual({ ok: false, reason: 'tooLarge' });
    expect(pulled).toBeLessThan(5);
  });

  it('refuses a body whose declared length is over the limit, and accepts one at the limit', async () => {
    const big = new Response('x', { headers: { 'content-length': String(DOWNLOAD_LIMIT_BYTES + 1) } });
    expect(await downloadBytes('https://fnx.tools/widgets/a.js', { fetcher: async () => big })).toEqual({ ok: false, reason: 'tooLarge' });
    const exact = await downloadBytes('https://fnx.tools/widgets/a.js', {
      fetcher: async () => new Response(new Uint8Array(DOWNLOAD_LIMIT_BYTES)),
    });
    expect(exact.ok && exact.bytes.byteLength).toBe(DOWNLOAD_LIMIT_BYTES);
  });

  it('a store file over the limit is a failed download', async () => {
    const req = await request('a', '1.0.0', 'code');
    const result = await fetchAndKeep(req, {
      store: fresh(),
      files: memoryFiles(),
      fetcher: async () => new Response(new Uint8Array(DOWNLOAD_LIMIT_BYTES + 1)),
    });
    expect(result).toEqual({ ok: false, reason: 'download' });
  });

  it('downloads again when the kept file is missing, and deletes the old file only after the new one passed', async () => {
    const store = fresh();
    const files = memoryFiles();
    const fetcher = vi.fn(async () => new Response(bytesOf('code')));
    const v1 = await request('a', '1.0.0', 'code');

    const first = await ensureKept(v1, { store, files, fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await ensureKept(v1, { store, files, fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);

    files.all.clear();
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeUndefined();
    const again = await ensureKept(v1, { store, files, fetcher });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(again.ok && again.fileId).not.toBe(first.ok && first.fileId);

    // a newer version that fails its check leaves the old file in place
    const v2 = await request('a', '1.1.0', 'newer');
    const refused = await fetchAndKeep(v2, { store, files, fetcher });
    expect(refused.ok).toBe(false);
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeDefined();

    // a newer version that passes sits beside the old one until the caller says the options point at it
    const newer = await fetchAndKeep(v2, { store, files, fetcher: async () => new Response(bytesOf('newer')) });
    expect(newer.ok).toBe(true);
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeDefined();
    await forgetFile('a', '1.0.0', { store, files });
    expect(await readKeptFile('a', '1.0.0', { store, files })).toBeUndefined();
    expect(await readKeptFile('a', '1.1.0', { store, files })).toBeDefined();
  });

  it("the backup's file list leaves out store widget files and keeps private ones", async () => {
    const store = fresh();
    const storeFileId = await putFile(new NodeBlob(['store widget']) as unknown as Blob);
    const privateFileId = await putFile(new NodeBlob(['private widget']) as unknown as Blob);
    store.write(FILES_KEY, { 'a@1.0.0': storeFileId }, 1);
    expect(keptStoreFileIds(store)).toEqual([storeFileId]);

    const { snapshot } = await exportSnapshot({ includeFiles: true }, { store });
    expect(snapshot.files.map((file) => file.id)).toEqual([privateFileId]);
    expect(await listFileIds()).toHaveLength(2);
    expect(await getFileBlob(storeFileId)).toBeDefined();
  });
});
