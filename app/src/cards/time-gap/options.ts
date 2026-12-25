import type { Language } from '../../platform/language/languages';
import { CITIES, type City } from '../../platform/places/cities';

/** A city the visitor picked, kept whole in the options: nothing is looked up again when the card draws. */
export interface PickedCity {
  /** A platform city's kebab-case id, or `geo-<number>` for a searched one. */
  id: string;
  /** IANA time zone; the gap is computed from it with Intl. */
  timeZone: string;
  latitude: number;
  longitude: number;
  /** The city's name in the language it was searched in (a platform city has both). */
  name: Partial<Record<Language, string>>;
  /** "Region, Country" in the language it was searched in; empty for a platform city. */
  detail: Partial<Record<Language, string>>;
}

/** What the visitor sets on this card: the cities, in the order they are shown. */
export interface TimeGapOptions {
  cities: PickedCity[];
}

export const OPTIONS_VERSION = 2;

const fromPlatform = (city: City): PickedCity => ({
  id: city.id,
  timeZone: city.timeZone,
  latitude: city.latitude,
  longitude: city.longitude,
  name: { ...city.name },
  detail: {},
});

/** A platform-list city as a picked one, by id. */
export const platformCity = (id: string): PickedCity | undefined => {
  const city = CITIES.find((c) => c.id === id);
  return city ? fromPlatform(city) : undefined;
};

export const DEFAULT_OPTIONS: TimeGapOptions = {
  cities: ['london', 'dubai', 'new-york'].flatMap((id) => platformCity(id) ?? []),
};

/** The most cities the options can hold. */
export const MAX_PICKED = 8;

/** The city's name in `language`; the other language's when it has none, its id as the last resort. */
export function cityName(city: PickedCity, language: Language): string {
  return city.name[language] || city.name.en || city.name.ar || city.id;
}

/** "Region, Country" in `language`, or the other language's, or an empty text. */
export function cityDetail(city: PickedCity, language: Language): string {
  return city.detail[language] || city.detail.en || city.detail.ar || '';
}

function isZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone === '') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const texts = (value: unknown): Partial<Record<Language, string>> => {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    ...(typeof v.en === 'string' && v.en ? { en: v.en } : {}),
    ...(typeof v.ar === 'string' && v.ar ? { ar: v.ar } : {}),
  };
};

/** One stored entry as a city, or nothing when it is not one (an old id string is looked up in the platform list). */
function readCity(entry: unknown): PickedCity | undefined {
  if (typeof entry === 'string') return platformCity(entry);
  if (!entry || typeof entry !== 'object') return undefined;
  const v = entry as Record<string, unknown>;
  if (typeof v.id !== 'string' || v.id === '' || !isZone(v.timeZone)) return undefined;
  const name = texts(v.name);
  if (!name.en && !name.ar) return undefined;
  return {
    id: v.id,
    timeZone: v.timeZone,
    latitude: Number(v.latitude) || 0,
    longitude: Number(v.longitude) || 0,
    name,
    detail: texts(v.detail),
  };
}

/** The picked cities that are well formed, once each, in order; the defaults when the options hold no list. */
export function pickedCities(options: TimeGapOptions | undefined): PickedCity[] {
  const seen = new Set<string>();
  const list: unknown[] = Array.isArray(options?.cities) ? options.cities : DEFAULT_OPTIONS.cities;
  return list.flatMap((entry) => {
    const city = readCity(entry);
    if (!city || seen.has(city.id)) return [];
    seen.add(city.id);
    return [city];
  });
}

/** Version 1 stored city ids from the platform list; each becomes that city with its time zone. Version 2 is read as it is. */
export function upgradeOptions(old: unknown): TimeGapOptions {
  const cities = old && typeof old === 'object' ? (old as { cities?: unknown }).cities : undefined;
  return Array.isArray(cities) ? { cities: pickedCities({ cities } as TimeGapOptions) } : DEFAULT_OPTIONS;
}
