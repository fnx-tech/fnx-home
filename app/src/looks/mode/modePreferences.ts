export type ManualMode = 'light' | 'dark';

export interface ModeSettings {
  /** System follows the computer's own dark or light (prefers-color-scheme); manual keeps `manual`; schedule follows the two times. */
  mode: 'system' | 'manual' | 'schedule';
  manual: ManualMode;
  /** `HH:mm`, 24-hour: when the page turns dark. */
  darkAt: string;
  /** `HH:mm`, 24-hour: when the page turns light. */
  lightAt: string;
}

/** Where the settings are kept in the device store, and the version of their shape (2 added `system`). */
export const MODE_STORE_KEY = 'look.mode';
export const MODE_STORE_VERSION = 2;

// Following the computer by default, so a first visit matches the rest of the visitor's screen.
export const DEFAULT_MODE_SETTINGS: ModeSettings = { mode: 'system', manual: 'light', darkAt: '18:00', lightAt: '06:00' };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isModeSettings(value: unknown): value is ModeSettings {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    (v.mode === 'system' || v.mode === 'manual' || v.mode === 'schedule') &&
    (v.manual === 'light' || v.manual === 'dark') &&
    typeof v.darkAt === 'string' &&
    TIME.test(v.darkAt) &&
    typeof v.lightAt === 'string' &&
    TIME.test(v.lightAt)
  );
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/**
 * Brings settings saved under an older version up to version 2. Version 1 had only manual and schedule, which version 2 keeps
 * as they were, so a visitor who chose one keeps it; only new visitors start on `system`.
 */
export function upgradeMode(old: unknown): ModeSettings {
  return isModeSettings(old) ? old : DEFAULT_MODE_SETTINGS;
}

/**
 * Whether the page is dark at `now` (the device's local time); `systemDark` is the computer's own choice, for `system`.
 * A schedule may cross midnight; equal times never turn dark.
 */
export function isDarkAt(settings: ModeSettings, now: Date, systemDark = false): boolean {
  if (settings.mode === 'system') return systemDark;
  if (settings.mode === 'manual') return settings.manual === 'dark';
  const minute = now.getHours() * 60 + now.getMinutes();
  const dark = minutesOf(settings.darkAt);
  const light = minutesOf(settings.lightAt);
  if (dark === light) return false;
  return dark < light ? minute >= dark && minute < light : minute >= dark || minute < light;
}
