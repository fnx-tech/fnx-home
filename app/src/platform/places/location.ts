import type { Place } from '../weather/types';
import { findCity } from './places';

/** The device-store key and shape version of the shared location (FT-T1). A change of shape bumps the version. */
export const LOCATION_KEY = 'place.location';
export const LOCATION_VERSION = 2;

/**
 * Where the visitor wants their places to be: the device's position, or one of our cities (`cityId` is an id in
 * `CITIES`). The coordinates are kept with it, so a reader needs no lookup.
 */
export type Location = Place & ({ kind: 'device' } | { kind: 'city'; cityId: string });

/** Baghdad until the visitor chooses (plan C3, C7); its coordinates come from the city list. */
const baghdad = findCity('baghdad');
if (!baghdad) throw new Error('The city list must hold Baghdad.');

export const BAGHDAD: Location = { kind: 'city', cityId: 'baghdad', latitude: baghdad.latitude, longitude: baghdad.longitude };

function hasCoordinates(v: Record<string, unknown>): v is Record<string, unknown> & Place {
  return typeof v.latitude === 'number' && typeof v.longitude === 'number';
}

export function isLocation(value: unknown): value is Location {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (!hasCoordinates(v)) return false;
  if (v.kind === 'device') return true;
  return v.kind === 'city' && typeof v.cityId === 'string' && findCity(v.cityId) !== undefined;
}

/**
 * Reads a location saved in the current shape or in version 1, where Baghdad was `kind: 'baghdad'` and the device
 * `kind: 'device'`; anything else is undefined.
 */
export function readLocation(value: unknown): Location | undefined {
  if (isLocation(value)) return value;
  if (typeof value === 'object' && value !== null && (value as Record<string, unknown>).kind === 'baghdad') {
    const v = value as Record<string, unknown>;
    if (hasCoordinates(v)) return BAGHDAD;
  }
  return undefined;
}

/** Brings a version 1 location up to version 2: Baghdad becomes the city `baghdad`; what cannot be read becomes Baghdad. */
export function upgradeLocation(old: unknown): Location {
  return readLocation(old) ?? BAGHDAD;
}

/** The IANA zone of a city location; undefined for the device, whose zone is the one the browser already uses. */
export function locationTimeZone(location: Location): string | undefined {
  return location.kind === 'city' ? findCity(location.cityId)?.timeZone : undefined;
}
