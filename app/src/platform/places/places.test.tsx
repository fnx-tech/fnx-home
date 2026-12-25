import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import AR from '../../words/ar.json';
import EN from '../../words/en.json';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { CITIES } from './cities';
import { BAGHDAD, LOCATION_KEY, LOCATION_VERSION, type Location, locationTimeZone, readLocation } from './location';
import { DEVICE_OPTION_ID, deviceTimeZone, findCity, listPlaceOptions } from './places';
import { useLocation } from './useLocation';

afterEach(cleanup);

describe('the city list', () => {
  it('holds the 40 cities with unique kebab-case ids and names in both languages', () => {
    expect(CITIES).toHaveLength(40);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(40);
    for (const c of CITIES) {
      expect(c.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(c.name.en && c.name.ar).toBeTruthy();
      expect(c.name.ar).toMatch(/^[؀-ۿ ]+$/);
    }
  });

  it('gives every city a time zone the browser knows', () => {
    for (const c of CITIES) {
      expect(() => new Intl.DateTimeFormat('en', { timeZone: c.timeZone }), c.id).not.toThrow();
      expect(new Intl.DateTimeFormat('en', { timeZone: c.timeZone }).resolvedOptions().timeZone, c.id).toBeTruthy();
    }
  });

  it('keeps positions on earth, to 4 decimals', () => {
    for (const c of CITIES) {
      expect(Math.abs(c.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.longitude)).toBeLessThanOrEqual(180);
      expect(Number(c.latitude.toFixed(4))).toBe(c.latitude);
      expect(Number(c.longitude.toFixed(4))).toBe(c.longitude);
    }
  });

  it('finds a city by id', () => {
    expect(findCity('delhi')?.timeZone).toBe('Asia/Kolkata');
    expect(findCity('new-york')?.timeZone).toBe('America/New_York');
    expect(findCity('nowhere')).toBeUndefined();
  });
});

describe('the options list', () => {
  it('offers the device first, under the name the caller gives, with its zone', () => {
    const en = listPlaceOptions('en', 'This device', 'Asia/Baghdad');
    expect(en[0]).toEqual({ id: DEVICE_OPTION_ID, name: 'This device', timeZone: 'Asia/Baghdad', isDevice: true });
    expect(en).toHaveLength(41);
  });

  it('has the device name in both languages', () => {
    expect(EN['place.device']).toBe('This device');
    expect(AR['place.device']).toBe('هذا الجهاز');
  });

  it('sorts the cities by their name in the language', () => {
    const names = (language: 'en' | 'ar') =>
      listPlaceOptions(language, 'x')
        .slice(1)
        .map((o) => o.name);
    expect(names('en').slice(0, 3)).toEqual(['Amman', 'Amsterdam', 'Ankara']);
    const ar = names('ar');
    expect(ar).toEqual([...ar].sort((a, b) => a.localeCompare(b, 'ar')));
  });

  it('reads the device zone from Intl', () => {
    expect(deviceTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(listPlaceOptions('en', 'x')[0]?.timeZone).toBe(deviceTimeZone());
  });
});

describe('the shared location', () => {
  const fresh = () => createDeviceStore(createMemoryBackend());
  const device: Location = { kind: 'device', latitude: 36.19, longitude: 44.01 };

  it('is Baghdad, from the city list, until it is set', () => {
    const { result } = renderHook(() => useLocation({ store: fresh() }));
    expect(result.current.location).toEqual(BAGHDAD);
    expect(BAGHDAD).toMatchObject({ latitude: findCity('baghdad')?.latitude, longitude: findCity('baghdad')?.longitude });
  });

  it('is kept under place.location and read back', () => {
    const store = fresh();
    const { result } = renderHook(() => useLocation({ store }));
    act(() => {
      result.current.setLocation(device);
    });
    expect(result.current.location).toEqual(device);
    expect(store.read<Location>(LOCATION_KEY, { version: LOCATION_VERSION })).toEqual(device);
  });

  it('carries a value from the legacy key once, and the new key wins afterwards', () => {
    const store = fresh();
    store.write('card.weather.place', device, 1);
    const { result } = renderHook(() => useLocation({ store, legacyKey: 'card.weather.place' }));
    expect(result.current.location).toEqual(device);
    expect(store.read<Location>(LOCATION_KEY, { version: LOCATION_VERSION })).toEqual(device);
    act(() => {
      result.current.setLocation(BAGHDAD);
    });
    expect(result.current.location).toEqual(BAGHDAD);
  });

  it('works when the legacy key is missing or holds something else', () => {
    const missing = renderHook(() => useLocation({ store: fresh(), legacyKey: 'card.weather.place' }));
    expect(missing.result.current.location).toEqual(BAGHDAD);
    const store = fresh();
    store.write('card.weather.place', { nonsense: true }, 1);
    const odd = renderHook(() => useLocation({ store, legacyKey: 'card.weather.place' }));
    expect(odd.result.current.location).toEqual(BAGHDAD);
    expect(store.read(LOCATION_KEY, { version: LOCATION_VERSION })).toBeUndefined();
  });
});

describe('the location shape', () => {
  it('is the city Baghdad by default, and a city has a zone while the device has none of its own', () => {
    expect(BAGHDAD).toMatchObject({ kind: 'city', cityId: 'baghdad' });
    expect(locationTimeZone(BAGHDAD)).toBe('Asia/Baghdad');
    expect(locationTimeZone({ kind: 'device', latitude: 1, longitude: 2 })).toBeUndefined();
  });

  it('reads version 1 values: Baghdad becomes the city, the device stays, junk and unknown cities are refused', () => {
    expect(readLocation({ kind: 'baghdad', latitude: 33.3152, longitude: 44.3661 })).toEqual(BAGHDAD);
    expect(readLocation({ kind: 'device', latitude: 1, longitude: 2 })).toEqual({ kind: 'device', latitude: 1, longitude: 2 });
    expect(readLocation({ kind: 'city', cityId: 'atlantis', latitude: 1, longitude: 2 })).toBeUndefined();
    expect(readLocation({ kind: 'baghdad' })).toBeUndefined();
  });

  it('upgrades a stored version 1 Baghdad when read', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write(LOCATION_KEY, { kind: 'baghdad', latitude: 33.3152, longitude: 44.3661 }, 1);
    const { result } = renderHook(() => useLocation({ store }));
    expect(result.current.location).toEqual(BAGHDAD);
  });
});
