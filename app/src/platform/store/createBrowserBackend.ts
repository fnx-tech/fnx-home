import type { StorageBackend } from './StorageBackend';

const KEY_PREFIX = 'fnx:';

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    // Reading `localStorage` itself throws when storage is blocked (private mode, cookies off).
    return null;
  }
}

/** localStorage under the `fnx:` prefix. Never throws; a value that cannot be saved is kept in memory for the session. */
export function createBrowserBackend(): StorageBackend {
  const sessionOnly = new Map<string, string>();
  let watching = false;

  // Another tab's later save of a key must win over this tab's memory copy of it, which is only ever the last value this tab failed to save.
  // Started at the first failed save and registered before any subscriber, so a listener that reads the key sees the other tab's value.
  const dropOnOtherTabSave = () => {
    if (watching) return;
    watching = true;
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.storageArea !== getLocalStorage()) return;
      if (event.key === null) sessionOnly.clear();
      else if (event.key.startsWith(KEY_PREFIX)) sessionOnly.delete(event.key.slice(KEY_PREFIX.length));
    });
  };

  return {
    get: (key) => {
      const held = sessionOnly.get(key);
      if (held !== undefined) return held;
      try {
        return getLocalStorage()?.getItem(KEY_PREFIX + key) ?? null;
      } catch {
        // A blocked read is the same as an absent key.
        return null;
      }
    },
    set: (key, value) => {
      try {
        const storage = getLocalStorage();
        if (!storage) throw new Error('storage unavailable');
        storage.setItem(KEY_PREFIX + key, value);
        sessionOnly.delete(key);
        return true;
      } catch {
        // Quota full or storage blocked: keep the value for this session only.
        sessionOnly.set(key, value);
        dropOnOtherTabSave();
        return false;
      }
    },
    remove: (key) => {
      sessionOnly.delete(key);
      try {
        getLocalStorage()?.removeItem(KEY_PREFIX + key);
      } catch {
        // Nothing stored that could be removed.
      }
    },
    keys: () => {
      const found = new Set(sessionOnly.keys());
      try {
        const storage = getLocalStorage();
        for (let index = 0; storage && index < storage.length; index++) {
          const name = storage.key(index);
          if (name?.startsWith(KEY_PREFIX)) found.add(name.slice(KEY_PREFIX.length));
        }
      } catch {
        // A blocked read lists only what is held for this session.
      }
      return [...found];
    },
    subscribe: (listener) => {
      const handleStorage = (event: StorageEvent) => {
        if (event.storageArea !== getLocalStorage()) return;
        if (event.key === null) listener(null);
        else if (event.key.startsWith(KEY_PREFIX)) listener(event.key.slice(KEY_PREFIX.length));
      };
      window.addEventListener('storage', handleStorage);
      return () => window.removeEventListener('storage', handleStorage);
    },
  };
}
