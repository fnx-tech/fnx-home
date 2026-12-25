import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { DEFAULT_SKY, isSkyId, SKY_STORE_KEY, SKY_STORE_VERSION, type SkyId } from './skyIds';

export interface UseSkyChoiceOptions {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseSkyChoiceReturn {
  sky: SkyId;
  setSky: (sky: SkyId) => void;
}

/** The sky the visitor picked, kept on the device; the default sky when nothing usable is saved. */
export function useSkyChoice({ store }: UseSkyChoiceOptions = {}): UseSkyChoiceReturn {
  const { value, setValue } = useStoredValue<SkyId>(SKY_STORE_KEY, { version: SKY_STORE_VERSION, store });
  return { sky: isSkyId(value) ? value : DEFAULT_SKY, setSky: (sky) => setValue(sky) };
}
