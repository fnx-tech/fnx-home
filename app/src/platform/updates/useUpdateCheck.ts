import { useEffect, useState } from 'react';
import { applyUpdate, CHECK_EVERY_MS, startUpdates, type WorkerContainer } from './swUpdates';

export interface UseUpdateCheckOptions {
  /** Defaults to `navigator.serviceWorker`; tests pass a fake. */
  container?: WorkerContainer;
  /** Defaults to production builds only: in development there is no sw.js. */
  enabled?: boolean;
  intervalMs?: number;
  /** Defaults to reloading the page; tests pass a spy. */
  reload?: () => void;
}

export interface UseUpdateCheckReturn {
  /** True while a new version is installed and waiting for the visitor. */
  updateWaiting: boolean;
  /** Hands over to the waiting version and reloads. */
  reload: () => Promise<void>;
}

function browserContainer(): WorkerContainer | undefined {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;
}

/** Registers the saved copy of the app and reports a new version waiting. Does nothing where service workers are missing. */
export function useUpdateCheck({
  container = browserContainer(),
  enabled = import.meta.env.PROD,
  intervalMs = CHECK_EVERY_MS,
  reload = () => window.location.reload(),
}: UseUpdateCheckOptions = {}): UseUpdateCheckReturn {
  const [waiting, setWaiting] = useState<ServiceWorker>();

  useEffect(() => {
    if (!enabled || !container) return;
    let stopped = false;
    let stop: (() => void) | undefined;
    startUpdates(container, setWaiting, intervalMs).then((handle) => {
      if (stopped) handle.stop();
      else stop = handle.stop;
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }, [container, enabled, intervalMs]);

  return {
    updateWaiting: waiting !== undefined,
    reload: async () => {
      if (waiting && container) await applyUpdate(waiting, container, reload);
    },
  };
}
