/** Brings a value saved under an older version up to the version being read. */
export type StoreUpgrade<T> = (old: unknown, fromVersion: number) => T;

export interface ReadOptions<T> {
  /** The version of the shape the caller reads. */
  version: number;
  /** Without it, a value saved under an older version is dropped. */
  upgrade?: StoreUpgrade<T>;
}

export interface StoredEntry<T> {
  value: T;
  /** Milliseconds since the epoch, when the value was written. */
  savedAt: number;
}

/** The one interface every part of the app uses for data kept on the device. */
export interface DeviceStore {
  /** The value, or undefined when absent, dropped, saved under a newer version, or unreadable. */
  read: <T>(key: string, options: ReadOptions<T>) => T | undefined;
  /** Like `read`, with the time the value was written. Returns the same object until the stored string changes. */
  readEntry: <T>(key: string, options: ReadOptions<T>) => StoredEntry<T> | undefined;
  /** Saves `value` under `version`. False when it could not be kept on the device (it is still read back this session). */
  write: <T>(key: string, value: T, version: number) => boolean;
  remove: (key: string) => void;
  /** Every key held. */
  keys: () => string[];
  /** The stored text of one key as it was written (version, time and value), for backups. Undefined when absent. */
  readRaw: (key: string) => string | undefined;
  /** Puts back text taken from `readRaw`. False when the text is not a store value or could not be kept; readers then apply their own version rules. */
  writeRaw: (key: string, raw: string) => boolean;
  /** Calls `listener` when the key changes here or in another tab. Returns the stop function. */
  subscribe: (key: string, listener: () => void) => () => void;
}
