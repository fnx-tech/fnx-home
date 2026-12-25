/** What the device store needs from a place that keeps strings. Values are opaque strings; keys are the store's own. */
export interface StorageBackend {
  /** The stored string, or null when the key is absent or the place cannot be read. */
  get: (key: string) => string | null;
  /** True when the string reached durable storage; false when it is only held for this session. Never throws. */
  set: (key: string, value: string) => boolean;
  remove: (key: string) => void;
  /** Every key held, without any prefix of the place's own. */
  keys: () => string[];
  /** Calls `listener` when another tab or window changes a key (the key, or null when everything changed). Returns the stop function. */
  subscribe: (listener: (key: string | null) => void) => () => void;
}
