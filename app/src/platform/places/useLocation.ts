import { useEffect } from 'react';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { useStoredValue } from '../store/useStoredValue';
import { BAGHDAD, LOCATION_KEY, LOCATION_VERSION, type Location, readLocation, upgradeLocation } from './location';

export interface UseLocationOptions {
  /** Defaults to the app's store; tests pass one built on the memory backend. */
  store?: DeviceStore;
  /**
   * An older key (version 1 shape) to carry over: read when `place.location` is missing, then written to
   * `place.location`. Missing or unreadable, it is ignored.
   */
  legacyKey?: string;
}

export interface UseLocationReturn {
  location: Location;
  setLocation: (next: Location) => boolean;
}

/** The shared location: Baghdad by default, or what the visitor set. Readers re-render when it changes. */
export function useLocation({ store = deviceStore, legacyKey }: UseLocationOptions = {}): UseLocationReturn {
  const { value, setValue } = useStoredValue<Location>(LOCATION_KEY, { version: LOCATION_VERSION, upgrade: upgradeLocation, store });
  const legacy = value === undefined && legacyKey ? store.read<unknown>(legacyKey, { version: 1 }) : undefined;
  const carried = readLocation(legacy);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the carry-over runs when an old value is found and the new key is empty.
  useEffect(() => {
    if (carried) setValue(carried);
  }, [carried?.kind, carried?.kind === 'city' ? carried.cityId : '', carried?.latitude, carried?.longitude]);

  return { location: value ?? carried ?? BAGHDAD, setLocation: setValue };
}
