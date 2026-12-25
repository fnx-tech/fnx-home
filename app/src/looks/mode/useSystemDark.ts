import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-color-scheme: dark)';

/** Whether the computer asks for dark (prefers-color-scheme); false where the browser cannot say. */
export function prefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The computer's dark or light, live: it changes the moment the visitor switches it on their computer. */
export function useSystemDark(): boolean {
  return useSyncExternalStore(subscribe, prefersDark);
}
