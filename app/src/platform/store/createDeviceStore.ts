import type { DeviceStore, ReadOptions, StoredEntry } from './DeviceStore';
import type { StorageBackend } from './StorageBackend';

interface CreateDeviceStoreOptions {
  now?: () => number;
}

interface Envelope {
  v: number;
  t: number;
  d: unknown;
}

interface CacheSlot {
  raw: string;
  version: number;
  entry: StoredEntry<unknown> | undefined;
}

function parseEnvelope(raw: string): Envelope | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { v, t, d } = parsed as Record<string, unknown>;
    if (typeof v !== 'number' || typeof t !== 'number') return null;
    return { v, t, d };
  } catch {
    // Text that is not JSON is unreadable, the same as absent.
    return null;
  }
}

function decode(raw: string, options: ReadOptions<unknown>): StoredEntry<unknown> | undefined {
  const envelope = parseEnvelope(raw);
  if (!envelope) return undefined;
  if (envelope.v === options.version) return { value: envelope.d, savedAt: envelope.t };
  // A newer shape than the caller knows is left untouched for the newer code.
  if (envelope.v > options.version || !options.upgrade) return undefined;
  try {
    return { value: options.upgrade(envelope.d, envelope.v), savedAt: envelope.t };
  } catch {
    // An upgrade that cannot read the old value drops it.
    return undefined;
  }
}

export function createDeviceStore(backend: StorageBackend, { now = Date.now }: CreateDeviceStoreOptions = {}): DeviceStore {
  const listeners = new Map<string, Set<() => void>>();
  const cache = new Map<string, CacheSlot>();

  function notify(key: string) {
    for (const listener of listeners.get(key) ?? []) listener();
  }

  // Reads never write: a dropped or upgraded value is replaced by the next write.
  function readEntry<T>(key: string, options: ReadOptions<T>): StoredEntry<T> | undefined {
    const raw = backend.get(key);
    if (raw === null) {
      cache.delete(key);
      return undefined;
    }
    const slot = cache.get(key);
    if (slot && slot.raw === raw && slot.version === options.version) return slot.entry as StoredEntry<T> | undefined;
    const entry = decode(raw, options as ReadOptions<unknown>);
    cache.set(key, { raw, version: options.version, entry });
    return entry as StoredEntry<T> | undefined;
  }

  return {
    readEntry,
    read: (key, options) => readEntry(key, options)?.value,
    write: (key, value, version) => {
      let raw: string | undefined;
      try {
        raw = JSON.stringify({ v: version, t: now(), d: value } satisfies Envelope);
      } catch {
        // A value JSON cannot hold (a cycle) is not saved.
        return false;
      }
      if (raw === undefined) return false;
      const persisted = backend.set(key, raw);
      notify(key);
      return persisted;
    },
    keys: () => backend.keys(),
    readRaw: (key) => backend.get(key) ?? undefined,
    writeRaw: (key, raw) => {
      if (!parseEnvelope(raw)) return false;
      const persisted = backend.set(key, raw);
      notify(key);
      return persisted;
    },
    remove: (key) => {
      backend.remove(key);
      cache.delete(key);
      notify(key);
    },
    subscribe: (key, listener) => {
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(listener);
      const stopBackend = backend.subscribe((changed) => {
        if (changed === null || changed === key) listener();
      });
      return () => {
        set.delete(listener);
        stopBackend();
      };
    },
  };
}
