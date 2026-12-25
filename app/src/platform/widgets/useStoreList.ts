import { useEffect, useState } from 'react';
import { type StoreClient, type StoreFailure, storeClient } from './client';
import type { Store } from './types';

/** `unavailable`: no list could be fetched and none was kept. `stale`: the list shown is the kept one because the fetch failed (not while the first fetch is still running). */
export type StoreListState =
  | { status: 'loading' }
  | { status: 'ready'; store: Store; savedAt: number; stale: boolean }
  | { status: 'unavailable'; failure: StoreFailure };

/** Fetches `store.json` when the component mounts and again on `reload`; shows the kept list while the fetch runs. */
export function useStoreList(client: StoreClient = storeClient): StoreListState & { reload: () => void } {
  const [state, setState] = useState<StoreListState>(() => {
    const kept = client.readKept();
    return kept ? { status: 'ready', store: kept.store, savedAt: kept.savedAt, stale: false } : { status: 'loading' };
  });

  function fetchList(signal?: AbortSignal) {
    return client.load(signal).then((result) => {
      if (signal?.aborted) return;
      if (result.store && result.savedAt !== undefined) {
        setState({ status: 'ready', store: result.store, savedAt: result.savedAt, stale: result.stale });
      } else {
        setState({ status: 'unavailable', failure: result.failure ?? 'network' });
      }
    });
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: the fetch starts when the client changes; `fetchList` only sets state.
  useEffect(() => {
    const controller = new AbortController();
    void fetchList(controller.signal);
    return () => controller.abort();
  }, [client]);

  return { ...state, reload: () => void fetchList() };
}
