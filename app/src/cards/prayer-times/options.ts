import { type AtPrayerId, isAtPrayerId, isMuezzinId, type MuezzinId } from './athan';

/** The calculation methods the card offers, by our id. Compute.ts maps each to its adhan method (the only place adhan is imported). The two Iraqi ones are our own angles and adjustments over adhan's `Other` (see compute.ts). */
export const METHOD_IDS = ['muslim-world-league', 'egyptian', 'umm-al-qura', 'karachi', 'tehran', 'iraq-shia', 'iraq-sunni'] as const;

export type MethodId = (typeof METHOD_IDS)[number];
export type SchoolId = 'shafi' | 'hanafi';

export const SCHOOL_IDS: readonly SchoolId[] = ['shafi', 'hanafi'];

export const PRAYER_IDS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerId = (typeof PRAYER_IDS)[number];

/** How long before a prayer the reminder may sound; 0 is at the prayer's own time. */
export const REMINDER_MINUTES = [0, 5, 10, 15, 30] as const;
export type ReminderMinutes = (typeof REMINDER_MINUTES)[number];

export interface ReminderOptions {
  on: boolean;
  minutesBefore: ReminderMinutes;
  /** The prayers that get a reminder. */
  prayers: PrayerId[];
  sound: boolean;
  notify: boolean;
  /** What sounds at the prayer time itself (the minutes-before reminder stays the chime). */
  atPrayer: AtPrayerId;
  muezzin: MuezzinId;
  /** 0 to 100. */
  volume: number;
}

export interface PrayerOptions {
  method: MethodId;
  school: SchoolId;
  reminders: ReminderOptions;
}

/** The two Iraqi methods fix their own Asr (Jafari: the standard shadow; the Sunni Endowment: the one its schedule was fitted with), so the school does not apply to them. */
export function methodHasSchool(method: MethodId): boolean {
  return method !== 'iraq-shia' && method !== 'iraq-sunni';
}

/** The owner's decision (2026-10-22): Iraq Shia Endowment (Jafari) with the standard-shadow (Shafi'i) Asr, which Jafari uses. A saved method or school is kept, only a box with no saved value follows the default. */
export const PRAYER_OPTIONS_DEFAULTS: PrayerOptions = {
  method: 'iraq-shia',
  school: 'shafi',
  reminders: {
    on: false,
    minutesBefore: 10,
    prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
    sound: true,
    notify: false,
    atPrayer: 'nothing',
    muezzin: 'standard-1',
    volume: 70,
  },
};
/** Version 2 added `reminders`; version 3 adds the athan (`atPrayer`, `muezzin`, `volume`). The upgrade keeps everything saved. */
export const PRAYER_OPTIONS_VERSION = 3;

export function isMethodId(value: unknown): value is MethodId {
  return typeof value === 'string' && (METHOD_IDS as readonly string[]).includes(value);
}

export function isSchoolId(value: unknown): value is SchoolId {
  return value === 'shafi' || value === 'hanafi';
}

function isReminderMinutes(value: unknown): value is ReminderMinutes {
  return (REMINDER_MINUTES as readonly unknown[]).includes(value);
}

function readReminders(value: unknown): ReminderOptions {
  const d = PRAYER_OPTIONS_DEFAULTS.reminders;
  const v = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const flag = (x: unknown, fallback: boolean) => (typeof x === 'boolean' ? x : fallback);
  return {
    on: flag(v.on, d.on),
    minutesBefore: isReminderMinutes(v.minutesBefore) ? v.minutesBefore : d.minutesBefore,
    prayers: Array.isArray(v.prayers) ? PRAYER_IDS.filter((id) => (v.prayers as unknown[]).includes(id)) : [...d.prayers],
    sound: flag(v.sound, d.sound),
    notify: flag(v.notify, d.notify),
    atPrayer: isAtPrayerId(v.atPrayer) ? v.atPrayer : d.atPrayer,
    muezzin: isMuezzinId(v.muezzin) ? v.muezzin : d.muezzin,
    volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 100 ? Math.round(v.volume) : d.volume,
  };
}

/** The options a box carries, with any missing or unknown part taken from the defaults. */
export function readOptions(value: unknown): PrayerOptions {
  const v = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    method: isMethodId(v.method) ? v.method : PRAYER_OPTIONS_DEFAULTS.method,
    school: isSchoolId(v.school) ? v.school : PRAYER_OPTIONS_DEFAULTS.school,
    reminders: readReminders(v.reminders),
  };
}

/** Older versions are read the same way: what was saved is kept, what is missing takes its default. */
export function upgradeOptions(old: unknown, _fromVersion: number): PrayerOptions {
  return readOptions(old);
}
