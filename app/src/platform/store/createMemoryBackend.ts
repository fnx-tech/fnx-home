import type { StorageBackend } from './StorageBackend';

export interface MemoryBackend extends StorageBackend {
  /** Test helper: change a key as another tab would, notifying subscribers. */
  changeExternally: (key: string, value: string | null) => void;
}

export function createMemoryBackend(): MemoryBackend {
  const values = new Map<string, string>();
  const listeners = new Set<(key: string | null) => void>();

  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      values.set(key, value);
      return true;
    },
    remove: (key) => {
      values.delete(key);
    },
    keys: () => [...values.keys()],
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    changeExternally: (key, value) => {
      if (value === null) values.delete(key);
      else values.set(key, value);
      for (const listener of listeners) listener(key);
    },
  };
}
