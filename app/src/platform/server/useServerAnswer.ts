import { useEffect, useState } from 'react';
import type { DeviceStore } from '../store/DeviceStore';
import { useStoredValue } from '../store/useStoredValue';
import type { ServerClient } from './client';
import type { Endpoint } from './endpoints';

interface Attempt {
  /** When the try started, in milliseconds. */
  at: number;
  phase: 'loading' | 'failed' | 'done';
}

export interface UseServerAnswerOptions<T> {
  /** Our server's client (FT-C4); the app passes `serverClient`, tests one built on a fake fetch. */
  client: ServerClient;
  endpoint: Endpoint<T>;
  /** The device-store key of the last answer, `card.<id>.data` (FT-C6). */
  key: string;
  /** The answer is asked for again this long after the last try. */
  refreshMs: number;
  /** Defaults to the app's store; tests pass the one their client keeps answers in. */
  store?: DeviceStore;
  /** A still picture (the gallery): no fetch and no timer, only the kept answer. */
  preview?: boolean;
}

export interface UseServerAnswerReturn<T> {
  /** The last answer and when it was fetched; undefined before the first one. */
  last: { data: T; savedAt: number } | undefined;
  /** The current time in milliseconds, renewed every minute. */
  now: number;
  isLoading: boolean;
  /** True when the last try failed (the last answer, if any, is still in `last`). */
  hasFailed: boolean;
  /** Asks now, whatever the time since the last try; does nothing while a try runs or in a preview. */
  refresh: () => void;
}

/**
 * A card's data from one of our server's endpoints (plan C2): the kept answer at once, a fetch when there is none or when
 * `refreshMs` has passed, and the last answer kept when a fetch fails. The answer is kept by the client under `key`.
 */
export function useServerAnswer<T>({
  client,
  endpoint,
  key,
  refreshMs,
  store,
  preview = false,
}: UseServerAnswerOptions<T>): UseServerAnswerReturn<T> {
  const { value, savedAt } = useStoredValue<T>(key, { version: endpoint.version, store });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (preview) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [preview]);

  const [attempt, setAttempt] = useState<Attempt>();
  const [isForced, setIsForced] = useState(false);
  // What the last try returned, for when the device could not keep it.
  const [fetched, setFetched] = useState<{ data: T; savedAt: number }>();

  const kept = value !== undefined && savedAt !== undefined && endpoint.isAnswer(value) ? { data: value, savedAt } : undefined;
  const last = kept ?? fetched;
  const isLoading = attempt?.phase === 'loading';
  const isDue = !preview && !isLoading && (isForced || attempt === undefined || now - attempt.at >= refreshMs);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a try starts when it falls due; the other values are read at that moment.
  useEffect(() => {
    if (!isDue) return;
    const at = Date.now();
    setAttempt({ at, phase: 'loading' });
    // A forced refresh asks the server even when the kept answer is still young.
    client.getCached(key, endpoint, isForced ? 0 : undefined).then((result) => {
      setIsForced(false);
      if (result.data !== undefined && result.savedAt !== undefined) setFetched({ data: result.data, savedAt: result.savedAt });
      setAttempt({ at, phase: result.failure ? 'failed' : 'done' });
    });
  }, [isDue]);

  return { last, now, isLoading, hasFailed: attempt?.phase === 'failed', refresh: () => setIsForced(true) };
}
