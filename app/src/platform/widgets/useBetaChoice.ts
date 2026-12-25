import type { DeviceStore } from '../store/DeviceStore';
import { useStoredValue } from '../store/useStoredValue';

export const BETA_KEY = 'widgets.beta';
export const BETA_VERSION = 1;

/** The visitor's "Show Beta widgets" switch, kept on the device; off until they turn it on. */
export function useBetaChoice(store?: DeviceStore): [boolean, (on: boolean) => void] {
  const { value, setValue } = useStoredValue<boolean>(BETA_KEY, { version: BETA_VERSION, store });
  return [value === true, (on) => void setValue(on)];
}
