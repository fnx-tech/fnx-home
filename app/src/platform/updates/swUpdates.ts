/** The generated service worker (`scripts/build-sw.mjs`), served from the site's root so it covers the whole page. */
export const SW_URL = '/sw.js';

/** The saved copy looks for a new version when the page opens and then this often (plan C6). */
export const CHECK_EVERY_MS = 6 * 60 * 60_000;

/** The parts of `navigator.serviceWorker` used here; tests pass a fake. */
export interface WorkerContainer {
  register: (url: string) => Promise<ServiceWorkerRegistration>;
  controller: ServiceWorker | null;
  addEventListener: (type: 'controllerchange', listener: () => void) => void;
  removeEventListener: (type: 'controllerchange', listener: () => void) => void;
}

/**
 * Calls `onWaiting` with the new worker once a new version has installed and is waiting for the visitor. A worker installing
 * for the very first time is not an update (nothing controls the page yet), so it is ignored. Returns the stop function.
 */
export function watchForWaiting(
  registration: ServiceWorkerRegistration,
  container: Pick<WorkerContainer, 'controller'>,
  onWaiting: (worker: ServiceWorker) => void,
): () => void {
  if (registration.waiting && container.controller) onWaiting(registration.waiting);

  const onFound = () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && container.controller) onWaiting(worker);
    });
  };
  registration.addEventListener('updatefound', onFound);
  return () => registration.removeEventListener('updatefound', onFound);
}

/** Asks the browser to look for a new version now and every `intervalMs`. A failed check (offline) is ignored. Returns the stop function. */
export function scheduleChecks(registration: { update: () => Promise<unknown> }, intervalMs = CHECK_EVERY_MS): () => void {
  const check = () => {
    registration.update().catch(() => undefined);
  };
  check();
  const timer = setInterval(check, intervalMs);
  return () => clearInterval(timer);
}

/** Hands over to the waiting version and calls `reload` once it has taken over (once only, however many times the browser says so). */
export function applyUpdate(worker: Pick<ServiceWorker, 'postMessage'>, container: WorkerContainer, reload: () => void): Promise<void> {
  return new Promise((resolve) => {
    const onChange = () => {
      container.removeEventListener('controllerchange', onChange);
      reload();
      resolve();
    };
    container.addEventListener('controllerchange', onChange);
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
}

export interface UpdatesHandle {
  stop: () => void;
}

/** Registers the saved copy, watches for a waiting version and schedules the checks. Never rejects: with no service worker the page just runs as before. */
export async function startUpdates(
  container: WorkerContainer,
  onWaiting: (worker: ServiceWorker) => void,
  intervalMs = CHECK_EVERY_MS,
): Promise<UpdatesHandle> {
  try {
    const registration = await container.register(SW_URL);
    const stopWatching = watchForWaiting(registration, container, onWaiting);
    const stopChecks = scheduleChecks(registration, intervalMs);
    return {
      stop: () => {
        stopWatching();
        stopChecks();
      },
    };
  } catch {
    return { stop: () => undefined };
  }
}
