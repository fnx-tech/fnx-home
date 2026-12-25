import type { Language } from '../language/languages';

/** A city found on the internet: the shape a card saves. Names are in the languages fetched so far. */
export interface GeoCity {
  /** `geo-<Open-Meteo id>`. */
  id: string;
  /** IANA time zone. */
  timeZone: string;
  latitude: number;
  longitude: number;
  name: Partial<Record<Language, string>>;
  /** "Region, Country". */
  detail: Partial<Record<Language, string>>;
}

/** Open-Meteo's free city search and lookup (no key): contacted only when a visitor types a city name in a card's options and picks one. */
const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
const GET_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/get';

/** A search starts from this many characters. */
export const MIN_QUERY = 2;

interface GeoResult {
  id?: number;
  name?: string;
  country?: string;
  admin1?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
}

/** A found city: what the picker shows, and the city to save. */
export interface FoundCity {
  /** "City, Region, Country" in the page language, repeats dropped. */
  label: string;
  city: GeoCity;
}

function toFound(r: GeoResult, language: Language): FoundCity | undefined {
  if (typeof r.id !== 'number' || !r.name || !r.timezone || typeof r.latitude !== 'number' || typeof r.longitude !== 'number') {
    return undefined;
  }
  const detail = [r.admin1, r.country].filter((p, i, all): p is string => !!p && p !== r.name && all.indexOf(p) === i).join(', ');
  return {
    label: detail ? `${r.name}, ${detail}` : r.name,
    city: {
      id: `geo-${r.id}`,
      timeZone: r.timezone,
      latitude: r.latitude,
      longitude: r.longitude,
      name: { [language]: r.name },
      detail: detail ? { [language]: detail } : {},
    },
  };
}

/** Cities matching `query` (10 at most), named in `language`; nothing under two characters, and no request is made for that. */
export async function searchCities(query: string, language: Language, signal?: AbortSignal): Promise<FoundCity[]> {
  const q = query.trim();
  if (q.length < MIN_QUERY) return [];
  const url = `${ENDPOINT}?${new URLSearchParams({ name: q, count: '10', language, format: 'json' })}`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Geocoding answered ${response.status}`);
  const body = (await response.json()) as { results?: GeoResult[] };
  return (body.results ?? []).flatMap((r) => toFound(r, language) ?? []);
}

/** The same city's name and "Region, Country" in `language`; undefined when the lookup fails, so the caller keeps what it has. */
export async function nameCityIn(city: GeoCity, language: Language, signal?: AbortSignal): Promise<GeoCity | undefined> {
  try {
    const id = city.id.replace(/^geo-/, '');
    const response = await fetch(`${GET_ENDPOINT}?${new URLSearchParams({ id, language })}`, { signal });
    if (!response.ok) return undefined;
    const found = toFound((await response.json()) as GeoResult, language);
    if (!found || found.city.id !== city.id) return undefined;
    return {
      ...city,
      name: { ...city.name, ...found.city.name },
      detail: { ...city.detail, ...found.city.detail },
    };
  } catch {
    return undefined;
  }
}
