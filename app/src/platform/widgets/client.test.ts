import { describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { createStoreClient, STORE_KEY, WIDGETS_BASE } from './client';
import fixture from './fixtures/store.json';

const fresh = () => createDeviceStore(createMemoryBackend(), { now: () => 1000 });
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('the store list client', () => {
  it('reads store.json from the store address with no cookies and no referrer, and keeps it', async () => {
    const store = fresh();
    const fetcher = vi.fn(async () => answer(fixture));
    const client = createStoreClient({ fetcher, store, now: () => 1000 });
    const result = await client.load();
    expect(result.stale).toBe(false);
    expect(result.store?.widgets.map((w) => w.id)).toEqual(['gpa-calculator', 'campus-weather', 'old-timer']);
    const [address, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(address).toBe(`${WIDGETS_BASE}store.json`);
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(client.readKept()?.savedAt).toBe(1000);
  });

  it('keeps the last list and shows it when the fetch fails', async () => {
    const store = fresh();
    await createStoreClient({ fetcher: async () => answer(fixture), store, now: () => 1000 }).load();
    const failing = createStoreClient({
      fetcher: async () => {
        throw new TypeError('offline');
      },
      store,
      now: () => 5000,
    });
    const result = await failing.load();
    expect(result.stale).toBe(true);
    expect(result.failure).toBe('network');
    expect(result.savedAt).toBe(1000);
    expect(result.store?.widgets).toHaveLength(3);
  });

  it('gives no list and no kept copy as a plain failure, for each kind', async () => {
    const run = (fetcher: typeof fetch) => createStoreClient({ fetcher, store: fresh() }).load();
    expect(await run(async () => answer({}, 500))).toMatchObject({ store: undefined, failure: 'status' });
    expect(await run(async () => answer({ storeVersion: 2, widgets: [] }))).toMatchObject({ store: undefined, failure: 'shape' });
    expect(await run(async () => new Response('not json'))).toMatchObject({ store: undefined, failure: 'shape' });
  });

  it('gives up after the time limit', async () => {
    const hang = ((_: unknown, init: RequestInit) =>
      new Promise((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      )) as unknown as typeof fetch;
    const result = await createStoreClient({ fetcher: hang, store: fresh(), timeoutMs: 5 }).load();
    expect(result.failure).toBe('timeout');
  });

  it('ignores a kept value of the wrong shape', () => {
    const store = fresh();
    store.write(STORE_KEY, { storeVersion: 9 }, 1);
    expect(createStoreClient({ store }).readKept()).toBeUndefined();
  });
});
