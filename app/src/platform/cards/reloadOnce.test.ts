import { afterEach, describe, expect, it, vi } from 'vitest';
import { isFileGone, missingFileUrl, reloadForMissingFile, reloadOnMissingFile, runningBuild, type WorkerHost } from './reloadOnce';

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
};
const answer = (status: number) => vi.fn(async () => ({ status }) as Response) as unknown as typeof fetch;
const URL_GONE = `${window.location.origin}/assets/Clock-abc.js`;

/** A service worker world: listeners are kept so a test can fire `controllerchange` and the worker's own state changes. */
function fakeHost(parts: { controlled?: boolean; waiting?: boolean; installing?: boolean; registered?: boolean } = {}) {
  const { controlled = true, waiting = false, installing = false, registered = true } = parts;
  const changes = new Set<() => void>();
  const states = new Set<() => void>();
  const postMessage = vi.fn();
  const worker = {
    state: waiting ? 'installed' : 'installing',
    postMessage,
    addEventListener: (_: string, fn: () => void) => states.add(fn),
  };
  const update = vi.fn(async () => undefined);
  const registration = { update, waiting: waiting ? worker : null, installing: installing ? worker : null };
  const host = {
    controller: controlled ? {} : null,
    register: vi.fn(),
    getRegistration: async () => (registered ? registration : undefined),
    addEventListener: (_: string, fn: () => void) => changes.add(fn),
    removeEventListener: (_: string, fn: () => void) => changes.delete(fn),
  } as unknown as WorkerHost;
  return {
    host,
    worker,
    update,
    postMessage,
    takeOver: () => {
      for (const fn of [...changes]) fn();
    },
    install: () => {
      worker.state = 'installed';
      for (const fn of [...states]) fn();
    },
  };
}

describe('reloading for a file that is gone', () => {
  afterEach(() => vi.useRealTimers());

  it('reads the address from the browser message, and none from one that names none', () => {
    expect(missingFileUrl(new TypeError('Failed to fetch dynamically imported module: https://fenix.test/assets/a-1.js'))).toBe(
      'https://fenix.test/assets/a-1.js',
    );
    expect(missingFileUrl(new Error('Unable to preload CSS for /assets/a-1.css'))).toBe('/assets/a-1.css');
    expect(missingFileUrl(new TypeError('Importing a module script failed.'))).toBeUndefined();
  });

  it('counts a file as gone only for 404 or 410 from this site', async () => {
    expect(await isFileGone(URL_GONE, answer(404))).toBe(true);
    expect(await isFileGone('/assets/x.js', answer(410))).toBe(true);
    expect(await isFileGone(URL_GONE, answer(200))).toBe(false);
    expect(await isFileGone(URL_GONE, answer(503))).toBe(false);
    expect(await isFileGone(URL_GONE, vi.fn().mockRejectedValue(new TypeError('offline')))).toBe(false);
    const other = answer(404);
    expect(await isFileGone('https://elsewhere.test/a.js', other)).toBe(false);
    expect(other).not.toHaveBeenCalled();
  });

  it('asks for the address again without the cache', async () => {
    const fetchFn = answer(404);
    await isFileGone(URL_GONE, fetchFn);
    expect(fetchFn).toHaveBeenCalledWith(URL_GONE, { cache: 'no-store' });
  });

  it('keeps the page when the line is bad: no reload, no mark', async () => {
    const reload = vi.fn();
    const storage = memory();
    for (const fetchFn of [answer(502), vi.fn().mockRejectedValue(new TypeError('offline'))]) {
      expect(await reloadForMissingFile(URL_GONE, { reload, storage, fetchFn, buildId: 'a', host: undefined })).toBe(false);
    }
    expect(await reloadForMissingFile(undefined, { reload, storage })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(storage.getItem('fnx-reloaded-for-missing-file')).toBeNull();
  });

  it('reloads at once when no worker controls the page', async () => {
    const reload = vi.fn();
    const none = fakeHost({ registered: false });
    expect(await reloadForMissingFile(URL_GONE, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: none.host })).toBe(
      true,
    );
    expect(await reloadForMissingFile(URL_GONE, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: undefined })).toBe(
      true,
    );
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('lets a waiting worker take over and reloads on controllerchange, once', async () => {
    const reload = vi.fn();
    const world = fakeHost({ waiting: true });
    const done = reloadForMissingFile(URL_GONE, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: world.host });
    await vi.waitFor(() => expect(world.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' }));
    expect(world.update).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    world.takeOver();
    world.takeOver();
    expect(await done).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits for a worker that is still installing, then hands over', async () => {
    const reload = vi.fn();
    const world = fakeHost({ installing: true });
    const done = reloadForMissingFile(URL_GONE, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: world.host });
    await vi.waitFor(() => expect(world.update).toHaveBeenCalled());
    await Promise.resolve();
    expect(world.postMessage).not.toHaveBeenCalled();
    world.install();
    await vi.waitFor(() => expect(world.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' }));
    world.takeOver();
    expect(await done).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads when the update check finds nothing newer', async () => {
    const reload = vi.fn();
    const world = fakeHost();
    await reloadForMissingFile(URL_GONE, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: world.host });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(world.postMessage).not.toHaveBeenCalled();
  });

  it('reloads anyway when the worker never takes over', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    const world = fakeHost({ waiting: true });
    const done = reloadForMissingFile(URL_GONE, {
      reload,
      storage: memory(),
      fetchFn: answer(404),
      buildId: 'a',
      host: world.host,
      takeOverMs: 5000,
    });
    await vi.advanceTimersByTimeAsync(4999);
    expect(reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(await done).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads once per build: never twice for one build, again for the next, and not when the mark cannot be kept', async () => {
    const reload = vi.fn();
    const storage = memory();
    const run = (buildId: string, store = storage) =>
      reloadForMissingFile(URL_GONE, { reload, storage: store, fetchFn: answer(404), buildId, host: undefined });
    expect(await run('/assets/index-A.js')).toBe(true);
    expect(await run('/assets/index-A.js')).toBe(false);
    expect(await run('/assets/index-B.js')).toBe(true);
    expect(await run('/assets/index-B.js')).toBe(false);
    expect(reload).toHaveBeenCalledTimes(2);
    expect(await run('/assets/index-C.js', { getItem: () => null, setItem: () => undefined })).toBe(false);
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    expect(await run('/assets/index-C.js', blocked)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('names the running build by the entry script address', () => {
    document.head.innerHTML = '<script type="module" src="/assets/index-XYZ.js"></script>';
    expect(runningBuild()).toBe('/assets/index-XYZ.js');
    document.head.innerHTML = '';
    expect(runningBuild()).toBe('');
  });

  it('answers vite:preloadError by checking the file, and never keeps the error away', async () => {
    const reload = vi.fn();
    const target = new EventTarget() as unknown as Window;
    reloadOnMissingFile(target, { reload, storage: memory(), fetchFn: answer(404), buildId: 'a', host: undefined });
    const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
      payload: new Error(`Unable to preload CSS for ${URL_GONE}`),
    });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });
});
