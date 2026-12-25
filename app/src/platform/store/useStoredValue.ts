import { useSyncExternalStore } from 'react';
import { deviceStore } from './appDeviceStore';
import type { DeviceStore, StoreUpgrade } from './DeviceStore';

export interface UseStoredValueOptions<T> {
  version: number;
  upgrade?: StoreUpgrade<T>;
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseStoredValueReturn<T> {
  /** Undefined when nothing usable is stored. */
  value: T | undefined;
  /** When the value was written, in milliseconds since the epoch. */
  savedAt: number | undefined;
  /** Takes the new value or a function of the current one. False when it could not be kept on the device. */
  setValue: (next: T | ((current: T | undefined) => T)) => boolean;
  removeValue: () => void;
}

/** Reads one stored value and re-renders when it changes here or in another tab. */
export function useStoredValue<T>(
  key: string,
  { version, upgrade, store = deviceStore }: UseStoredValueOptions<T>,
): UseStoredValueReturn<T> {
  const readOptions = { version, upgrade };
  const entry = useSyncExternalStore(
    (onChange) => store.subscribe(key, onChange),
    () => store.readEntry<T>(key, readOptions),
  );

  function setValue(next: T | ((current: T | undefined) => T)): boolean {
    const resolved = typeof next === 'function' ? (next as (current: T | undefined) => T)(store.read<T>(key, readOptions)) : next;
    return store.write(key, resolved, version);
  }

  return { value: entry?.value, savedAt: entry?.savedAt, setValue, removeValue: () => store.remove(key) };
}
