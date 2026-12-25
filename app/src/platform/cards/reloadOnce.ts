import { tabSession } from '../store/tabSession';
import { applyUpdate, type WorkerContainer } from '../updates/swUpdates';

const KEY = 'fnx-reloaded-for-missing-file';

/** How long the newest worker has to take over before the page reloads anyway. */
export const TAKE_OVER_MS = 8000;

/** `navigator.serviceWorker` as far as this file uses it; tests pass a fake. */
export type WorkerHost = WorkerContainer & { getRegistration: () => Promise<ServiceWorkerRegistration | undefined> };

export interface MissingFileDeps {
  reload?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  fetchFn?: typeof fetch;
  /** Left out where the browser has no service workers. */
  host?: WorkerHost;
  buildId?: string;
  takeOverMs?: number;
}

/**
 * Tells builds apart: the address of the page's entry script changes with every build (it is `/src/main.tsx` in development).
 * The mark that a reload happened holds this id, so each build may reload once.
 */
export function runningBuild(doc: Document = document): string {
  return doc.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? '';
}

/** The address a failed script or style load names in its message, or undefined (Safari names none). */
export function missingFileUrl(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /(?:^|[\s:])((?:https?:\/\/|\/)[^\s'"]+)/.exec(message)?.[1];
}

/** Asks for the file again, past every cache; true only for a 404 or 410 from this site: any other failure leaves the file in doubt. */
export async function isFileGone(url: string, fetchFn: typeof fetch = (...args) => fetch(...args)): Promise<boolean> {
  try {
    const address = new URL(url, window.location.href);
    if (address.origin !== window.location.origin) return false;
    const response = await fetchFn(address.href, { cache: 'no-store' });
    return response.status === 404 || response.status === 410;
  } catch {
    return false;
  }
}

/** Saves the mark for this build; false when it is already there or cannot be kept (a reload that cannot be remembered could repeat for ever). */
function markBuild(id: string, storage?: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  try {
    const store = storage ?? tabSession();
    if (store.getItem(KEY) === id) return false;
    store.setItem(KEY, id);
    return store.getItem(KEY) === id;
  } catch {
    return false;
  }
}

/**
 * Lets the newest worker take over, then reloads: a page an old worker controls would be served the old `index.html`, which names the
 * same deleted file. It reloads at once with no worker, or when nothing newer exists, and after `timeoutMs` whatever happens.
 */
function takeOverThenReload(host: WorkerHost | undefined, reload: () => void, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reloaded = false;
    const go = () => {
      if (reloaded) return;
      reloaded = true;
      clearTimeout(timer);
      reload();
      resolve();
    };
    const hand = async () => {
      const registration = await host?.getRegistration();
      if (!host || !registration || !host.controller) return go();
      await registration.update().catch(() => undefined);
      const worker = registration.waiting ?? registration.installing;
      if (!worker) return go();
      if (worker.state !== 'installed') {
        await new Promise<void>((installed) => {
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' || worker.state === 'redundant') installed();
          });
        });
      }
      if (worker.state === 'redundant') return go();
      await applyUpdate(worker, host, go);
    };
    timer = setTimeout(go, timeoutMs);
    hand().catch(go);
  });
}

let inFlight: Promise<boolean> | undefined;

/**
 * For a script or style file that failed to load (an open tab after a release: its old file names are gone). Reloads the page, once per
 * build, only when the file's address answers 404 or 410 from this site; any other failure (offline, a bad line) is left to the caller's
 * own error, so what the visitor typed is kept. Returns whether it reloaded.
 */
export function reloadForMissingFile(url: string | undefined, deps: MissingFileDeps = {}): Promise<boolean> {
  if (url === undefined) return Promise.resolve(false);
  inFlight ??= (async () => {
    try {
      const id = deps.buildId ?? runningBuild();
      if (!(await isFileGone(url, deps.fetchFn))) return false;
      if (!markBuild(id, deps.storage)) return false;
      const host =
        deps.host ?? (typeof navigator !== 'undefined' && navigator.serviceWorker ? (navigator.serviceWorker as WorkerHost) : undefined);
      await takeOverThenReload(host, deps.reload ?? (() => window.location.reload()), deps.takeOverMs ?? TAKE_OVER_MS);
      return true;
    } finally {
      inFlight = undefined;
    }
  })();
  return inFlight;
}

/** Vite raises `vite:preloadError` when a file a lazy import needs fails to load; the file is checked and the page reloads when it is gone. */
export function reloadOnMissingFile(target: Pick<Window, 'addEventListener'> = window, deps?: MissingFileDeps): void {
  target.addEventListener('vite:preloadError', (event) => {
    void reloadForMissingFile(missingFileUrl((event as Event & { payload?: unknown }).payload), deps);
  });
}
