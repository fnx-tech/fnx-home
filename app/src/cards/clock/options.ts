import { CITIES } from '../../platform/places/cities';
import { findCity } from '../../platform/places/places';

/** What the visitor sets on the clock (platform contract section 1). */
export const FACES = ['digital', 'classic', 'modern', 'ring'] as const;
export type Face = (typeof FACES)[number];

/** The `place` value that follows the device; any other value is a city id from the platform's city list. */
export const DEVICE_PLACE = 'device';

export interface ClockOptions {
  face: Face;
  showWeekday: boolean;
  showDay: boolean;
  showMonth: boolean;
  showYear: boolean;
  /** AM/PM on the digital and ring faces. */
  hour12: boolean;
  /** `device` or a city id (CITIES); the zone comes from the city, so cities that share a zone stay distinct. */
  place: string;
  /** The face's background: '' for the face's own, else a pale swatch from Fenix ColorSwatchPicker (css form). */
  faceColor: string;
}

export const DEFAULT_OPTIONS: ClockOptions = {
  face: 'digital',
  showWeekday: true,
  showDay: true,
  showMonth: true,
  showYear: true,
  hour12: false,
  place: DEVICE_PLACE,
  faceColor: '',
};

export const OPTIONS_VERSION = 3;

/**
 * The swatch values ColorSwatchPicker stores in highlight mode: a brand role, or a role mixed with the background. Only
 * these are kept, so a stored value cannot carry anything else into the face's style.
 */
const SWATCH_VALUE = /^(rgb\(var\(--[a-z0-9-]+\)\)|color-mix\(in srgb, rgb\(var\(--[a-z0-9-]+\)\) \d{1,3}%, rgb\(var\(--background\)\)\))$/;

export const isFaceColor = (value: unknown): value is string => typeof value === 'string' && SWATCH_VALUE.test(value);

const isFace = (value: unknown): value is Face => FACES.includes(value as Face);

/** Whatever the platform hands over, made into a full set of options (stored values may be partial or older). */
export function readOptions(value: unknown): ClockOptions {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const flag = (key: keyof ClockOptions): boolean =>
    typeof v[key] === 'boolean' ? (v[key] as boolean) : (DEFAULT_OPTIONS[key] as boolean);
  return {
    face: isFace(v.face) ? v.face : DEFAULT_OPTIONS.face,
    showWeekday: flag('showWeekday'),
    showDay: flag('showDay'),
    showMonth: flag('showMonth'),
    showYear: flag('showYear'),
    hour12: flag('hour12'),
    place: typeof v.place === 'string' && findCity(v.place) ? v.place : DEFAULT_OPTIONS.place,
    faceColor: isFaceColor(v.faceColor) ? v.faceColor : DEFAULT_OPTIONS.faceColor,
  };
}

/** The zone to format in; undefined means the device's own. */
export const zoneOf = (options: ClockOptions): string | undefined => findCity(options.place)?.timeZone;

/**
 * Version 1 stored an IANA zone as `timeZone`; it becomes the first city with that zone, else the device. Version 2 had
 * no face colour; reading it fills the default (the face's own).
 */
export function upgradeOptions(old: unknown, fromVersion: number): ClockOptions {
  const v = (old && typeof old === 'object' ? old : {}) as Record<string, unknown>;
  if (fromVersion >= 2) return readOptions(old);
  const city = typeof v.timeZone === 'string' ? CITIES.find((c) => c.timeZone === v.timeZone) : undefined;
  return readOptions({ ...v, place: city ? city.id : DEVICE_PLACE });
}

/** Analog faces and the ring show seconds, so they tick every second. */
export const showsSeconds = (face: Face): boolean => face !== 'digital';
