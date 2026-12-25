// Cities and the device's zone. No network: the list is data in this folder and the zone comes from Intl.
import { inLanguage, type Language } from '../language/languages';
import { CITIES, type City } from './cities';

/** The device entry's id in `listPlaceOptions`; no city uses it. */
export const DEVICE_OPTION_ID = 'device';

export interface PlaceOption {
  id: string;
  name: string;
  timeZone: string;
  isDevice: boolean;
}

export function findCity(id: string): City | undefined {
  return CITIES.find((c) => c.id === id);
}

/** The device's IANA time zone; UTC when the browser does not say. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/**
 * The device first, named `deviceName` (the caller's word, `t('place.device')`, FT-W1), then every city by its name in
 * `language`, sorted in that language.
 */
export function listPlaceOptions(language: Language, deviceName: string, deviceZone: string = deviceTimeZone()): PlaceOption[] {
  const cities = CITIES.map((c) => ({ id: c.id, name: inLanguage(c.name, language), timeZone: c.timeZone, isDevice: false })).sort((a, b) =>
    a.name.localeCompare(b.name, language),
  );
  return [{ id: DEVICE_OPTION_ID, name: deviceName, timeZone: deviceZone, isDevice: true }, ...cities];
}
