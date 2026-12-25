import { afterEach, describe, expect, it, vi } from 'vitest';
import { nameCityIn, searchCities } from './geocode';

const BODY = {
  results: [
    {
      id: 4250542,
      name: 'Springfield',
      admin1: 'Illinois',
      country: 'United States',
      latitude: 39.80172,
      longitude: -89.64371,
      timezone: 'America/Chicago',
    },
    { id: 1, name: 'No zone', country: 'X', latitude: 1, longitude: 1 },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe('searchCities', () => {
  it('asks Open-Meteo with the language, makes no request under two characters, and drops results without a zone', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => BODY });
    vi.stubGlobal('fetch', fetchMock);
    expect(await searchCities('s', 'en')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    const found = await searchCities('spring', 'ar');
    expect(found.map((f) => f.label)).toEqual(['Springfield, Illinois, United States']);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://geocoding-api.open-meteo.com/v1/search?name=spring&count=10&language=ar&format=json',
    );
    expect(found[0]?.city.name).toEqual({ ar: 'Springfield' });
  });
});

describe('nameCityIn', () => {
  const city = {
    id: 'geo-4250542',
    timeZone: 'America/Chicago',
    latitude: 1,
    longitude: 2,
    name: { en: 'Springfield' },
    detail: { en: 'Illinois, United States' },
  };

  it('adds the name and region in the other language, keeping the first', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...BODY.results[0], name: 'سبرينغفيلد', admin1: 'إلينوي', country: 'الولايات المتحدة' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const named = await nameCityIn(city, 'ar');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://geocoding-api.open-meteo.com/v1/get?id=4250542&language=ar');
    expect(named?.name).toEqual({ en: 'Springfield', ar: 'سبرينغفيلد' });
    expect(named?.detail).toEqual({ en: 'Illinois, United States', ar: 'إلينوي, الولايات المتحدة' });
  });

  it('gives nothing when the call fails or answers another city', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await nameCityIn(city, 'ar')).toBeUndefined();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...BODY.results[0], id: 9 }) }));
    expect(await nameCityIn(city, 'ar')).toBeUndefined();
  });
});
