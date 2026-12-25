import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { BAGHDAD, LOCATION_KEY, LOCATION_VERSION, type Location } from '../../platform/places/location';
import { findCity } from '../../platform/places/places';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { prayerDay } from './compute';
import { PRAYER_OPTIONS_DEFAULTS } from './options';
import { PrayerTimesCard } from './PrayerTimesCard';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
const NOW = new Date('2026-07-15T10:00:00Z');

function cityLocation(id: string): Location {
  const city = findCity(id);
  if (!city) throw new Error(id);
  return { kind: 'city', cityId: id, latitude: city.latitude, longitude: city.longitude };
}

function show(location: Location | undefined, language: 'en' | 'ar' = 'en') {
  const store = createDeviceStore(createMemoryBackend());
  if (location) store.write(LOCATION_KEY, location, LOCATION_VERSION);
  const list = words[language] as Record<string, string>;
  const box: CardBox & { options?: unknown } = {
    w: 6,
    h: 1,
    size: '6x1',
    language,
    t: (key) => list[key] ?? key,
    options: {},
    id: 'prayer-times',
  };
  return render(<PrayerTimesCard box={box} store={store} />);
}

/** The six times of the day at a place, written in that place's zone with 24-hour Western digits. */
function expectedTimes(location: Location, timeZone: string): string[] {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
  return prayerDay(location, NOW, PRAYER_OPTIONS_DEFAULTS, timeZone).list.map((m) => format.format(m.time));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('prayer times card: the chosen place', () => {
  it('shows a city in its own time zone, not the device zone', () => {
    const tokyo = cityLocation('tokyo');
    show(tokyo);
    const times = expectedTimes(tokyo, 'Asia/Tokyo');
    for (const t of times) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    // Tokyo and Baghdad are six hours apart, so Baghdad's Fajr is not on a Tokyo card.
    const baghdadFajr = expectedTimes(cityLocation('tokyo'), 'Asia/Baghdad')[0] ?? '';
    expect(times).not.toContain(baghdadFajr);
    expect(screen.queryByText(baghdadFajr)).toBeNull();
  });

  it('shows Baghdad, the default, in the Baghdad zone', () => {
    show(undefined);
    for (const t of expectedTimes(BAGHDAD, 'Asia/Baghdad')) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  });

  it('reads a version 1 Baghdad saved before cities existed as the city Baghdad', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write(LOCATION_KEY, { kind: 'baghdad', latitude: BAGHDAD.latitude, longitude: BAGHDAD.longitude }, 1);
    const list = en as Record<string, string>;
    render(
      <PrayerTimesCard
        box={{ w: 6, h: 1, size: '6x1', language: 'en', t: (k) => list[k] ?? k, options: {}, id: 'prayer-times' }}
        store={store}
      />,
    );
    for (const t of expectedTimes(BAGHDAD, 'Asia/Baghdad')) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
  });
});
