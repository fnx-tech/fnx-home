import { TIMEOUT_MS } from '../server/config';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { WIDGETS_BASE } from './base';
import { readStore } from './shape';
import type { Store } from './types';

/** Where the store's files are: `store.json`, `<id>/<version>.js` and `<id>/<version>.svg`. Plain hosting that allows reading from `https://fnx.tools`. Set once in `base.ts`. */
export { WIDGETS_BASE };

export const STORE_KEY = 'widgets.store';
export const STORE_VERSION = 1;

/** Why the list could not be fetched: too slow, no connection or a refused read, an error status, or a body that is not a store. */
export type StoreFailure = 'timeout' | 'network' | 'status' | 'shape';

/** The list to show, when it was fetched, and whether it is the last kept one because a fetch failed (FT-C6). */
export interface StoreResult {
  store: Store | undefined;
  savedAt: number | undefined;
  stale: boolean;
  failure?: StoreFailure;
}

export interface StoreClientOptions {
  base?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  store?: DeviceStore;
  now?: () => number;
}

export interface StoreClient {
  /** The kept list without any request. */
  readKept: () => { store: Store; savedAt: number } | undefined;
  /** Fetches `store.json` and keeps it. A failure gives the kept list with `stale` set, or no list. Never throws. */
  load: (signal?: AbortSignal) => Promise<StoreResult>;
}

/** The one reader of `store.json`. It sends no cookies and no referrer, and reads the answer through `readStore`. */
export function createStoreClient({
  base = WIDGETS_BASE,
  fetcher,
  timeoutMs = TIMEOUT_MS,
  store = deviceStore,
  now = Date.now,
}: StoreClientOptions = {}): StoreClient {
  function readKept() {
    const found = store.readEntry<Store>(STORE_KEY, { version: STORE_VERSION });
    // a kept value of the wrong shape (hand-edited, or from a broken write) is not a list
    const kept = found ? readStore(found.value) : null;
    return found && kept ? { store: kept, savedAt: found.savedAt } : undefined;
  }

  async function fetchList(signal?: AbortSignal): Promise<{ store: Store } | { failure: StoreFailure }> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const stop = () => controller.abort();
    signal?.addEventListener('abort', stop);
    if (signal?.aborted) controller.abort();
    try {
      const response = await (fetcher ?? fetch)(new URL('store.json', base).href, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      if (!response.ok) return { failure: 'status' };
      const list = readStore(await response.json());
      return list ? { store: list } : { failure: 'shape' };
    } catch (error) {
      if (timedOut) return { failure: 'timeout' };
      return { failure: error instanceof SyntaxError ? 'shape' : 'network' };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }

  async function load(signal?: AbortSignal): Promise<StoreResult> {
    const result = await fetchList(signal);
    if ('store' in result) {
      store.write(STORE_KEY, result.store, STORE_VERSION);
      return { store: result.store, savedAt: now(), stale: false };
    }
    const kept = readKept();
    return { store: kept?.store, savedAt: kept?.savedAt, stale: kept !== undefined, failure: result.failure };
  }

  return { readKept, load };
}

export const storeClient: StoreClient = createStoreClient();
