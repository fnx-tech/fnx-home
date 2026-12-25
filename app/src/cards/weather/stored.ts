import { BAGHDAD, type Location } from '../../platform/places/location';
import type { Forecast, Place } from '../../platform/weather/types';

/** The card's old place key. The location now lives in the platform (`place.location`); this key is only read once to carry a choice over. */
export const PLACE_KEY = 'card.weather.place';
export const PLACE_VERSION = 1;
/** The device-store key and shape version of the card's last answer (FT-C6). A change of shape bumps the version here. */
export const DATA_KEY = 'card.weather.data';
export const DATA_VERSION = 3;

/** The last answer is fetched again this long after the last try (FT-C6). */
export const REFRESH_MS = 30 * 60_000;

/** Which place the visitor sees: Baghdad until they allow their own location (plan C3). Kept in the platform (`place.location`). */
export type StoredPlace = Location;

export { BAGHDAD };

/** The last answer, with the place it belongs to; the store adds the time it was written. */
export interface StoredForecast {
  placeKey: string;
  forecast: Forecast;
}

/**
 * Version 1 had no feels-like, humidity, wind, UV, rain chance, sunrise or sunset; version 2 had no gusts, dew point,
 * pressure, visibility or UV peak hour, and six hours instead of 24. An older answer is kept as it is: the missing
 * values read as undefined and every size leaves them out until the next fetch, so the card still shows it offline.
 */
export function upgradeStoredForecast(old: unknown): StoredForecast {
  return old as StoredForecast;
}

/** Two places a kilometre apart share an answer. */
export function placeKeyOf({ latitude, longitude }: Place): string {
  return `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}
