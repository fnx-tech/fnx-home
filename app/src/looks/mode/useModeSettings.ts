import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import {
  DEFAULT_MODE_SETTINGS,
  isModeSettings,
  MODE_STORE_KEY,
  MODE_STORE_VERSION,
  type ModeSettings,
  upgradeMode,
} from './modePreferences';

export interface UseModeSettingsOptions {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseModeSettingsReturn {
  settings: ModeSettings;
  setSettings: (patch: Partial<ModeSettings>) => void;
}

/** The visitor's dark and light settings, kept on the device; the defaults when nothing usable is saved. */
export function useModeSettings({ store }: UseModeSettingsOptions = {}): UseModeSettingsReturn {
  const { value, setValue } = useStoredValue<ModeSettings>(MODE_STORE_KEY, { version: MODE_STORE_VERSION, upgrade: upgradeMode, store });
  const settings = isModeSettings(value) ? value : DEFAULT_MODE_SETTINGS;
  return { settings, setSettings: (patch) => setValue({ ...settings, ...patch }) };
}
