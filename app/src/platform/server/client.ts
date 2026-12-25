import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { SERVER_BASE, TIMEOUT_MS, usesFixtures } from './config';
import type { Endpoint, ServerRequest } from './endpoints';

/** Why a call gave no answer: no server address set, too slow, no connection, an error status, an answer of the wrong shape, or the caller stopped it. */
export type ServerFailure = 'unavailable' | 'timeout' | 'network' | 'status' | 'shape' | 'aborted';

export type ServerResult<T> = { ok: true; data: T } | { ok: false; failure: ServerFailure; status?: number };

/** What `getCached` gives: the answer to show, when it was fetched, and whether it is the last kept one because a fetch failed. */
export interface CachedResult<T> {
  data: T | undefined;
  savedAt: number | undefined;
  stale: boolean;
  failure?: ServerFailure;
}

export interface ServerClientOptions {
  /** Defaults to `SERVER_BASE`. Empty means no server yet: no request is made; calls fail as `unavailable`, or are answered from the fixtures where `fixtures` allows. */
  base?: string;
  /** Whether a missing base is answered from the fixtures. Defaults to `usesFixtures`: local development and tests. */
  fixtures?: boolean;
  /** Defaults to the browser's `fetch`; tests pass a fake. */
  fetcher?: typeof fetch;
  timeoutMs?: number;
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  now?: () => number;
}

export interface ServerClient {
  /** Never throws: every failure is a result. */
  call: <T>(endpoint: Endpoint<T>, request?: ServerRequest, signal?: AbortSignal) => Promise<ServerResult<T>>;
  /**
   * The answer kept under `key` while it is younger than `maxAge`, else a fresh one (kept with its time). When the fetch
   * fails, the last kept answer is returned with `stale` set (FT-C6).
   */
  getCached: <T>(
    key: string,
    endpoint: Endpoint<T>,
    maxAge?: number,
    request?: ServerRequest,
    signal?: AbortSignal,
  ) => Promise<CachedResult<T>>;
}

function urlOf(base: string, endpoint: Endpoint<unknown>, request: ServerRequest): string {
  const path = endpoint.path.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(request.params?.[name] ?? ''));
  const query = request.query ? `?${new URLSearchParams(request.query)}` : '';
  return `${base.replace(/\/+$/, '')}${path}${query}`;
}

/**
 * The client for our server (plan C2). It sends no cookies and no identifier, gives up after a timeout, and reads every answer
 * through the endpoint's shape check. While the base address is unset it makes no request: it fails as `unavailable`, or in development and tests answers from the endpoint's fixture.
 */
export function createServerClient({
  base = SERVER_BASE,
  fixtures = usesFixtures(base),
  fetcher,
  timeoutMs = TIMEOUT_MS,
  store = deviceStore,
  now = Date.now,
}: ServerClientOptions = {}): ServerClient {
  async function call<T>(endpoint: Endpoint<T>, request: ServerRequest = {}, signal?: AbortSignal): Promise<ServerResult<T>> {
    if (!base) {
      if (!fixtures) return { ok: false, failure: 'unavailable' };
      const answer = endpoint.fixture(request);
      return endpoint.isAnswer(answer) ? { ok: true, data: answer } : { ok: false, failure: 'shape' };
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const stop = () => controller.abort();
    signal?.addEventListener('abort', stop);
    if (signal?.aborted) controller.abort();

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (request.body !== undefined) headers['Content-Type'] = 'application/json';
    if (request.token) headers.Authorization = `Bearer ${request.token}`;

    try {
      const response = await (fetcher ?? fetch)(urlOf(base, endpoint, request), {
        method: endpoint.method,
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        keepalive: request.keepalive,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      if (!response.ok) return { ok: false, failure: 'status', status: response.status };
      const raw: unknown = await response.json();
      return endpoint.isAnswer(raw) ? { ok: true, data: raw } : { ok: false, failure: 'shape' };
    } catch (error) {
      if (timedOut) return { ok: false, failure: 'timeout' };
      if (controller.signal.aborted) return { ok: false, failure: 'aborted' };
      // a body that is not JSON reads as a wrong shape; anything else is a lost connection
      return { ok: false, failure: error instanceof SyntaxError ? 'shape' : 'network' };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }

  async function getCached<T>(
    key: string,
    endpoint: Endpoint<T>,
    maxAge: number = endpoint.maxAge,
    request: ServerRequest = {},
    signal?: AbortSignal,
  ): Promise<CachedResult<T>> {
    const found = store.readEntry<T>(key, { version: endpoint.version });
    // a kept value of the wrong shape (hand-edited, or from a broken write) is not an answer
    const kept = found && endpoint.isAnswer(found.value) ? found : undefined;
    if (kept && now() - kept.savedAt < maxAge) return { data: kept.value, savedAt: kept.savedAt, stale: false };

    const result = await call(endpoint, request, signal);
    if (result.ok) {
      store.write(key, result.data, endpoint.version);
      return { data: result.data, savedAt: now(), stale: false };
    }
    return { data: kept?.value, savedAt: kept?.savedAt, stale: kept !== undefined, failure: result.failure };
  }

  return { call, getCached };
}

/** The app's client. */
export const serverClient: ServerClient = createServerClient();
