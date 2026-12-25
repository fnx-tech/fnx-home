import { deviceStore } from '../../platform/store/appDeviceStore';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { DEFAULT_MODE_SETTINGS, isDarkAt, isModeSettings, MODE_STORE_KEY, MODE_STORE_VERSION, upgradeMode } from './modePreferences';
import { prefersDark } from './useSystemDark';

/**
 * Sets the `.dark` class on the root element from the stored mode, synchronously. Call it before the first render so a
 * visitor who is in dark mode never sees a light frame; `useColourMode` keeps the class right after that.
 */
export function applyStoredMode(store: DeviceStore = deviceStore, now: Date = new Date()): void {
  const value = store.read<unknown>(MODE_STORE_KEY, { version: MODE_STORE_VERSION, upgrade: upgradeMode });
  const settings = isModeSettings(value) ? value : DEFAULT_MODE_SETTINGS;
  document.documentElement.classList.toggle('dark', isDarkAt(settings, now, prefersDark()));
}
