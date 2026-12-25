import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { LOCATION_KEY, LOCATION_VERSION } from '../../platform/places/location';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { Forecast, Place, WeatherClient } from '../../platform/weather/types';
import { card } from './card';
import { BAGHDAD, DATA_KEY, DATA_VERSION, PLACE_KEY, PLACE_VERSION, placeKeyOf, type StoredForecast, type StoredPlace } from './stored';
import { WeatherCard } from './WeatherCard';
import { weatherSkyAt } from './weatherScene';
import { weatherView } from './weatherView';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
type Lang = keyof typeof words;

// Thursday 22 October 2026, 14:20 in Baghdad (11:20 UTC).
const NOON = new Date('2026-10-22T11:20:00Z');
const MINUTE = 60_000;

const FORECAST: Forecast = {
  timeZone: 'Asia/Baghdad',
  current: {
    time: '2026-10-22T14:15',
    temperature: 31.4,
    code: 1,
    isDay: true,
    feelsLike: 29.6,
    humidity: 22,
    windSpeed: 14.5,
    windDirection: 315,
    uvIndex: 5.1,
    precipitation: 0,
    windGusts: 31.2,
    dewPoint: 6.4,
    pressure: 1012.3,
    visibility: 24140,
  },
  hours: [
    { time: '2026-10-22T15:00', temperature: 32, code: 2, isDay: true, rainChance: 0 },
    { time: '2026-10-22T16:00', temperature: 30, code: 3, isDay: true, rainChance: 40 },
    { time: '2026-10-22T17:00', temperature: 27, code: 3, isDay: true, rainChance: 20 },
    { time: '2026-10-22T18:00', temperature: 24, code: 0, isDay: false, rainChance: 0 },
  ],
  days: [
    {
      date: '2026-10-22',
      high: 33,
      low: 18,
      code: 1,
      rainChance: 45,
      uvMax: 6,
      uvPeak: '2026-10-22T12:00',
      sunrise: '2026-10-22T06:01',
      sunset: '2026-10-22T17:21',
    },
    { date: '2026-10-23', high: 29, low: 17, code: 3, rainChance: 0, uvMax: 5, uvPeak: undefined, sunrise: undefined, sunset: undefined },
    { date: '2026-10-24', high: 28, low: 16, code: 63, rainChance: 70, uvMax: 3, uvPeak: undefined, sunrise: undefined, sunset: undefined },
    { date: '2026-10-25', high: 25, low: 15, code: 0, rainChance: 0, uvMax: 7, uvPeak: undefined, sunrise: undefined, sunset: undefined },
  ],
};

/** The forecast as the client now gives it: the next 18 hours from 15:00 and today plus seven days. */
const FULL_FORECAST: Forecast = {
  ...FORECAST,
  hours: Array.from({ length: 24 }, (_, n) => {
    const at = new Date(Date.UTC(2026, 9, 22, 15 + n));
    return {
      time: at.toISOString().slice(0, 16),
      temperature: 20 + (n % 10),
      code: 2,
      isDay: true,
      rainChance: n === 3 ? 35 : 0,
    };
  }),
  days: [
    ...FORECAST.days,
    ...['26', '27', '28', '29'].map((date) => ({
      date: `2026-10-${date}`,
      high: 26,
      low: 12,
      code: 2,
      rainChance: 0,
      uvMax: 5,
      uvPeak: undefined,
      sunrise: undefined,
      sunset: undefined,
    })),
  ],
};

/** A client whose answers the test decides (Q2): nothing here reaches the network. */
function mockClient(
  overrides: Partial<WeatherClient> = {},
): WeatherClient & { forecast: ReturnType<typeof vi.fn>; locate: ReturnType<typeof vi.fn> } {
  return {
    forecast: vi.fn().mockResolvedValue(FORECAST),
    locate: vi.fn().mockResolvedValue({ latitude: 36.19, longitude: 44.01 } satisfies Place),
    ...overrides,
  } as WeatherClient & { forecast: ReturnType<typeof vi.fn>; locate: ReturnType<typeof vi.fn> };
}

function boxOf(size: string, language: Lang): CardBox {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const list = words[language] as Record<string, string>;
  return { w, h, size, language, t: (key) => list[key] ?? key, options: {}, id: 'weather' };
}

function setup(size: string, client: WeatherClient, seed?: (store: ReturnType<typeof createDeviceStore>) => void, language: Lang = 'en') {
  const store = createDeviceStore(createMemoryBackend());
  seed?.(store);
  const view = render(<WeatherCard box={boxOf(size, language)} client={client} store={store} />);
  return { store, ...view };
}

/** Lets the mocked client's promises settle, then returns. */
const settle = () => act(async () => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOON);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the card definition', () => {
  it('offers 3×2, 4×2, 4×4 and 4×6, starts at 3×2 and declares Open-Meteo with its reason and when', () => {
    expect(card.sizes).toEqual([
      { w: 3, h: 2 },
      { w: 4, h: 2 },
      { w: 4, h: 4 },
      { w: 4, h: 6 },
    ]);
    expect(card.startSize).toEqual({ w: 3, h: 2 });
    expect(card.outside).toHaveLength(1);
    expect(card.outside[0]).toMatchObject({ address: 'https://api.open-meteo.com/v1/forecast' });
  });
});

describe('each size shows its own parts', () => {
  it('shows a loading placeholder until the first answer', () => {
    setup('3x2', mockClient({ forecast: vi.fn(() => new Promise<Forecast>(() => {})) }));
    expect(screen.getByLabelText('Loading the weather')).toHaveAttribute('aria-busy', 'true');
  });

  it('3x2 shows now, the place, today’s high and low and when it was updated; no facts, hours or days', async () => {
    setup('3x2', mockClient());
    await settle();
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mostly clear').length).toBeGreaterThan(0);
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
    expect(screen.getAllByLabelText('High 33°').length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText('Low 18°').length).toBeGreaterThan(0);
    expect(screen.getByText('Updated now')).toBeInTheDocument();
    expect(screen.queryByText('Humidity')).toBeNull();
    expect(screen.queryByText('15:00')).toBeNull();
    expect(screen.queryByText('Fri')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('4x2 adds feels-like, wind with its direction, humidity, today’s rain chance and the location button', async () => {
    setup('4x2', mockClient());
    await settle();
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
    expect(screen.getAllByLabelText('High 33°').length).toBeGreaterThan(0);
    for (const label of ['Feels like', 'Wind', 'Humidity', 'Rain']) expect(screen.getByText(label)).toBeInTheDocument();
    for (const value of ['30°', '15 km/h', '22%', '45%']) expect(screen.getAllByText(value).length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: 'from the north-west' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeInTheDocument();
    expect(screen.queryByText('15:00')).toBeNull();
    expect(screen.queryByText('UV index')).toBeNull();
    expect(screen.getByText('Updated now')).toBeInTheDocument();
  });

  it('4x4 adds the UV index, sunrise and sunset, the next hours with their rain chance and the next three days', async () => {
    setup('4x4', mockClient());
    await settle();
    expect(screen.getByText('UV index')).toBeInTheDocument();
    expect(screen.getByLabelText('Sunrise 06:01')).toBeInTheDocument();
    expect(screen.getByLabelText('Sunset 17:21')).toBeInTheDocument();
    for (const hour of ['15:00', '16:00', '17:00', '18:00']) expect(screen.getByText(hour)).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    for (const day of ['Fri', 'Sat', 'Sun']) expect(screen.getByText(day)).toBeInTheDocument();
    expect(screen.getByText('70%')).toBeInTheDocument();
    expect(screen.getByText('25°')).toBeInTheDocument();
    expect(screen.queryByText('Thu')).toBeNull();
    for (const extra of ['Gusts', 'Pressure', 'UV peak', 'Waxing gibbous']) expect(screen.queryByText(extra)).toBeNull();
  });

  it('4x6 shows more than 4x4: the air, the next 18 hours, seven days, the UV peak hour and the moon', async () => {
    setup('4x6', mockClient({ forecast: vi.fn().mockResolvedValue(FULL_FORECAST) }));
    await settle();
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getByText('UV index')).toBeInTheDocument();
    expect(screen.getByLabelText('Sunrise 06:01')).toBeInTheDocument();
    for (const label of ['Gusts', 'Dew point', 'Pressure', 'Visibility']) expect(screen.getByText(label)).toBeInTheDocument();
    for (const value of ['31 km/h', '6°', '1012 hPa', '24 km']) expect(screen.getAllByText(value).length).toBeGreaterThan(0);
    for (const hour of ['15:00', '18:00', '21:00', '00:00', '03:00', '06:00']) {
      expect(screen.getByText(hour)).toBeInTheDocument();
    }
    expect(screen.queryByText('09:00')).toBeNull();
    expect(screen.queryByText('16:00')).toBeNull();
    expect(screen.getByText('35%')).toBeInTheDocument();
    for (const day of ['Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday']) {
      expect(screen.getByText(day)).toBeInTheDocument();
    }
    for (const row of screen.getByText('Friday').closest('ul')?.children ?? []) expect(row).toHaveClass('h-4');
    expect(screen.getByText('UV peak')).toBeInTheDocument();
    // Only today's UV peak hour: the hours stop at 06:00.
    expect(screen.getAllByText('12:00')).toHaveLength(1);
    expect(screen.getByLabelText('Moon Waxing gibbous')).toHaveTextContent('Waxing gibbous');
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeInTheDocument();
  });

  it('writes the large figure as its number with the unit apart, read aloud as one value', async () => {
    setup('3x2', mockClient());
    await settle();
    expect(screen.getByText('31', { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    expect(screen.getByText('°C', { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    expect(screen.getByText('31°C')).toHaveClass('sr-only');
  });

  it('names each fact by its icon, with the word read aloud and as the tooltip', async () => {
    setup('4x2', mockClient());
    await settle();
    const word = screen.getByText('Humidity');
    expect(word).toHaveClass('sr-only');
    expect(word.parentElement).toHaveTextContent('22%');
    fireEvent.pointerMove(word.parentElement as HTMLElement);
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Humidity');
  });

  it('4x6 writes its six hours short ("15") and reads the full time aloud', async () => {
    setup('4x6', mockClient({ forecast: vi.fn().mockResolvedValue(FULL_FORECAST) }));
    await settle();
    expect(screen.getByText('15', { selector: '[aria-hidden="true"]' })).toBeInTheDocument();
    expect(screen.getByText('15:00')).toHaveClass('sr-only');
  });

  it('4x6 in Arabic: the new words by meaning, Western digits', async () => {
    setup('4x6', mockClient({ forecast: vi.fn().mockResolvedValue(FULL_FORECAST) }), undefined, 'ar');
    await settle();
    expect(screen.getAllByText('1012 مليبار').length).toBeGreaterThan(0);
    expect(screen.getByText('نقطة الندى')).toBeInTheDocument();
    expect(screen.getByText('أحدب متزايد')).toBeInTheDocument();
    expect(screen.getByText('الخميس')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[٠-٩]/);
  });

  it('shows Arabic words and Western digits in Arabic', async () => {
    setup('4x4', mockClient(), undefined, 'ar');
    await settle();
    expect(screen.getByText('قليل الغيوم')).toBeInTheDocument();
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getByText('الجمعة')).toBeInTheDocument();
    expect(screen.getAllByText('15 كم/س').length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/[٠-٩]/);
  });
});

describe('the last data (FT-C6)', () => {
  function seed(store: ReturnType<typeof createDeviceStore>, minutesAgo: number) {
    vi.setSystemTime(new Date(NOON.getTime() - minutesAgo * MINUTE));
    const data: StoredForecast = { placeKey: placeKeyOf(BAGHDAD), forecast: FORECAST };
    store.write(DATA_KEY, data, DATA_VERSION);
    vi.setSystemTime(NOON);
  }

  it('keeps a saved answer of the old shape and shows it without the new values', () => {
    const store = createDeviceStore(createMemoryBackend());
    vi.setSystemTime(new Date(NOON.getTime() - 5 * MINUTE));
    const { feelsLike: _, humidity: __, ...oldCurrent } = FORECAST.current;
    store.write(DATA_KEY, { placeKey: placeKeyOf(BAGHDAD), forecast: { ...FORECAST, current: oldCurrent } }, 1);
    vi.setSystemTime(NOON);
    const client = mockClient();
    render(<WeatherCard box={boxOf('4x2', 'en')} client={client} store={store} />);
    expect(screen.getByText('Updated 5 min ago')).toBeInTheDocument();
    expect(screen.queryByText('Feels like')).toBeNull();
    expect(screen.getByText('Wind')).toBeInTheDocument();
    expect(client.forecast).not.toHaveBeenCalled();
  });

  it('shows a fresh saved answer at once and does not fetch', () => {
    const client = mockClient();
    const store = createDeviceStore(createMemoryBackend());
    seed(store, 5);
    render(<WeatherCard box={boxOf('4x2', 'en')} client={client} store={store} />);
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getByText('Updated 5 min ago')).toBeInTheDocument();
    expect(client.forecast).not.toHaveBeenCalled();
  });

  it('with the client failing, keeps the saved answer and its time and says it could not update', async () => {
    const client = mockClient({ forecast: vi.fn().mockRejectedValue(new Error('offline')) });
    const store = createDeviceStore(createMemoryBackend());
    seed(store, 45);
    render(<WeatherCard box={boxOf('4x2', 'en')} client={client} store={store} />);
    await settle();
    expect(client.forecast).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('31°C').length).toBeGreaterThan(0);
    expect(screen.getByText('Could not update')).toBeInTheDocument();
    expect(store.read<StoredForecast>(DATA_KEY, { version: DATA_VERSION })?.forecast).toEqual(FORECAST);
  });

  it('3x2 says it could not update when the update failed', async () => {
    const client = mockClient({ forecast: vi.fn().mockRejectedValue(new Error('offline')) });
    const store = createDeviceStore(createMemoryBackend());
    seed(store, 45);
    render(<WeatherCard box={boxOf('3x2', 'en')} client={client} store={store} />);
    await settle();
    expect(screen.getByText('Could not update')).toBeInTheDocument();
  });

  it('3x2 drops the high and low in a narrow box so the place keeps its name', async () => {
    const { container } = setup('3x2', mockClient());
    await settle();
    const highLow = container.querySelector('[class*="@container(max-width:7.5rem)"]');
    expect(highLow).not.toBeNull();
    expect(highLow?.querySelector('svg')).not.toBeNull();
  });

  it('with nothing saved and the client failing, says the weather is not available', async () => {
    setup('3x2', mockClient({ forecast: vi.fn().mockRejectedValue(new Error('offline')) }));
    await settle();
    expect(screen.getByText('Weather is not available right now')).toBeInTheDocument();
  });

  it('shows the time in Arabic with Western digits', () => {
    const store = createDeviceStore(createMemoryBackend());
    seed(store, 5);
    render(<WeatherCard box={boxOf('4x2', 'ar')} client={mockClient()} store={store} />);
    expect(screen.getByText('آخر تحديث منذ 5 دقائق')).toBeInTheDocument();
  });
});

describe('the place (plan C3)', () => {
  it('uses Baghdad until a location is given', async () => {
    const client = mockClient();
    setup('4x2', client);
    await settle();
    expect(client.forecast).toHaveBeenCalledTimes(1);
    expect(client.forecast.mock.calls[0]?.[0]).toMatchObject({ latitude: BAGHDAD.latitude, longitude: BAGHDAD.longitude });
    expect(client.locate).not.toHaveBeenCalled();
  });

  it('switches to the visitor’s location when they tap the button, keeps it in the store and fetches for it', async () => {
    const client = mockClient();
    const { store } = setup('4x2', client);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    await settle();
    expect(client.forecast).toHaveBeenCalledTimes(2);
    expect(client.forecast.mock.calls[1]?.[0]).toMatchObject({ latitude: 36.19, longitude: 44.01 });
    expect(store.read<StoredPlace>(LOCATION_KEY, { version: LOCATION_VERSION })).toMatchObject({ kind: 'device', latitude: 36.19 });
    expect(screen.getByText('My location')).toBeInTheDocument();
  });

  it('carries a choice saved under the card’s old key over to place.location, and fetches for it', async () => {
    const client = mockClient();
    const { store } = setup('4x2', client, (s) =>
      s.write<StoredPlace>(PLACE_KEY, { kind: 'device', latitude: 36.19, longitude: 44.01 }, PLACE_VERSION),
    );
    await settle();
    expect(client.forecast.mock.calls[0]?.[0]).toMatchObject({ latitude: 36.19, longitude: 44.01 });
    expect(store.read<StoredPlace>(LOCATION_KEY, { version: LOCATION_VERSION })).toEqual({
      kind: 'device',
      latitude: 36.19,
      longitude: 44.01,
    });
  });

  it('keeps the current place and says so when the location is refused', async () => {
    const client = mockClient({ locate: vi.fn().mockRejectedValue(new Error('denied')) });
    setup('4x2', client);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    await settle();
    expect(screen.getByText('Location not allowed. Keeping the current place.')).toBeInTheDocument();
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
    expect(client.forecast).toHaveBeenCalledTimes(1);
  });
});

describe('the refresh', () => {
  it('fetches again 30 minutes after the last try, and not before', async () => {
    const client = mockClient();
    setup('3x2', client);
    await settle();
    expect(client.forecast).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(29 * MINUTE));
    expect(client.forecast).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(MINUTE));
    expect(client.forecast).toHaveBeenCalledTimes(2);
  });
});

describe('the sky behind the card', () => {
  // Baghdad is UTC+3; the day's sunrise is 06:01 and its sunset 17:21.
  const at = (local: string) => Date.parse(`2026-10-22T${local}:00+03:00`);

  it('follows the place’s own sunrise and sunset: dawn, day, dusk and night', () => {
    const phaseAt = (local: string) => {
      const scene = weatherSkyAt(at(local), FORECAST);
      return scene.blend < 0.5 ? scene.from : scene.to;
    };
    expect(phaseAt('06:10')).toBe('dawn');
    expect(phaseAt('12:00')).toBe('day');
    expect(phaseAt('17:15')).toBe('dusk');
    expect(phaseAt('22:00')).toBe('night');
  });

  it('puts the sun on its arc by day, high at midday, and the moon and stars by night', () => {
    const morning = weatherSkyAt(at('08:00'), FORECAST);
    const midday = weatherSkyAt(at('11:41'), FORECAST);
    const night = weatherSkyAt(at('23:00'), FORECAST);
    expect(morning.sun && midday.sun && morning.sun.x < midday.sun.x && midday.sun.y < morning.sun.y).toBe(true);
    expect(midday.moon).toBeUndefined();
    expect(midday.stars).toBe(0);
    expect(night.sun).toBeUndefined();
    expect(night.moon?.phase).toBeGreaterThanOrEqual(0);
    expect(night.stars).toBe(0.8);
  });

  it('draws the weather now: rain hides the stars', () => {
    const rainy = { ...FORECAST, current: { ...FORECAST.current, code: 63 } };
    expect(weatherSkyAt(at('23:00'), rainy)).toMatchObject({ weather: 'rain', stars: 0 });
  });

  it('holds still in a preview, and moves on the page', async () => {
    const client = mockClient();
    const { container } = setup('4x4', client);
    await settle();
    expect(container.querySelector('[data-sky-phase]')?.getAttribute('data-sky-phase')).toBe('day');
    expect(container.querySelector('[data-sky-motion]')?.getAttribute('data-sky-motion')).toBe('moving');
    cleanup();
    const preview = render(
      <WeatherCard box={{ ...boxOf('4x4', 'en'), preview: true }} client={client} store={createDeviceStore(createMemoryBackend())} />,
    );
    expect(preview.container.querySelector('[data-sky-motion]')?.getAttribute('data-sky-motion')).toBe('still');
    expect(preview.container.querySelector('animate, animateTransform')).toBeNull();
  });

  it.each(['3x2', '4x2', '4x4', '4x6'])(
    '%s hangs the sun and the clouds in the top band, the frame’s padding, never behind the text',
    async (size) => {
      const { container } = setup(size, mockClient());
      await settle();
      const band = container.querySelector<HTMLElement>('[data-sky-band]');
      const frame = container.querySelector<HTMLElement>('[data-part="frame"]');
      expect(band?.classList.contains('h-3') && frame?.classList.contains('p-3')).toBe(true);
      expect(band?.querySelector('[data-sky-body="sun"]')).not.toBeNull();
      expect(band?.querySelector('[data-sky-body="cloud"]')).not.toBeNull();
      for (const body of container.querySelectorAll('[data-sky-body]')) expect(band?.contains(body)).toBe(true);
    },
  );

  it('hangs the moon in the band at night, with no sun', async () => {
    vi.setSystemTime(new Date('2026-10-22T20:00:00Z'));
    const { container } = setup('4x6', mockClient());
    await settle();
    const band = container.querySelector('[data-sky-band]');
    expect(band?.querySelector('[data-sky-body="moon"]')).not.toBeNull();
    expect(container.querySelector('[data-sky-body="sun"]')).toBeNull();
  });

  it('moves the sun along the band with the hour, left to right in Arabic too', async () => {
    const sunAt = async (utc: string) => {
      vi.setSystemTime(new Date(utc));
      const { container } = setup('4x4', mockClient(), undefined, 'ar');
      await settle();
      const band = container.querySelector<HTMLElement>('[data-sky-band]');
      const sun = band?.querySelector<SVGElement>('[data-sky-body="sun"]');
      const place = { dir: band?.getAttribute('dir'), start: Number.parseFloat(sun?.style.insetInlineStart ?? 'NaN') };
      cleanup();
      return place;
    };
    const morning = await sunAt('2026-10-22T05:00:00Z');
    const afternoon = await sunAt('2026-10-22T12:30:00Z');
    expect(morning.dir).toBe('ltr');
    expect(morning.start).toBeLessThan(afternoon.start);
  });

  it.each(['transparent', 'color'] as const)('draws no sky under the %s surface, and keeps it under default and solid', async (surface) => {
    const client = mockClient();
    const clear = render(
      <WeatherCard
        box={{ ...boxOf('4x4', 'en'), surface, surfaceColor: 'rgb(var(--palette-blue-soft))' }}
        client={client}
        store={createDeviceStore(createMemoryBackend())}
      />,
    );
    await settle();
    expect(clear.container.querySelector('[data-sky-phase]')).toBeNull();
    cleanup();
    for (const kept of ['default', 'solid'] as const) {
      const view = render(
        <WeatherCard box={{ ...boxOf('4x4', 'en'), surface: kept }} client={client} store={createDeviceStore(createMemoryBackend())} />,
      );
      await settle();
      expect(view.container.querySelector('[data-sky-phase]')).not.toBeNull();
      cleanup();
    }
  });
});

describe('weather card: its own design under each surface', () => {
  const draw = async (surface?: CardBox['surface'], surfaceColor?: string) => {
    const view = render(
      <WeatherCard
        box={{ ...boxOf('3x2', 'en'), surface, surfaceColor }}
        client={mockClient()}
        store={createDeviceStore(createMemoryBackend())}
      />,
    );
    await settle();
    return view.container;
  };
  const frame = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-part="frame"]');

  it('is drawn without a Fenix Card by default', () => {
    expect(card.face).toBe('none');
  });

  it.each([undefined, 'default'] as const)('Default (%s) is a window onto the sky, with a sheen and an edge', async (surface) => {
    const container = await draw(surface);
    expect(frame(container)?.getAttribute('data-surface')).toBe('sky');
    expect(frame(container)?.className).toMatch(/bg-cards-surface/);
    expect(frame(container)?.querySelector('[data-sky-phase]')).not.toBeNull();
    expect(frame(container)?.querySelector('[data-part="sheen"]')).not.toBeNull();
    expect(frame(container)?.querySelector('[data-part="edge"]')).not.toBeNull();
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
  });

  it('Solid draws no frame of its own: the platform Card holds the sky and the content', async () => {
    const container = await draw('solid');
    expect(frame(container)).toBeNull();
    expect(container.querySelector('[data-sky-phase]')).not.toBeNull();
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
  });

  it('Transparent keeps the window but no fill: no sky, no sheen, no edge, no shadow', async () => {
    const container = await draw('transparent');
    const own = frame(container);
    expect(own?.getAttribute('data-surface')).toBe('none');
    expect(own?.style.backgroundColor).toBe('');
    expect(own?.className).not.toMatch(/shadow|bg-/);
    expect(own?.querySelector('[data-sky-phase], [data-part="sheen"], [data-part="edge"]')).toBeNull();
    expect(screen.getByText('Baghdad')).toBeInTheDocument();
  });

  it('Colour fills the window with the picked colour, in place of the sky', async () => {
    const surfaceColor = 'rgb(var(--palette-rose-soft))';
    const container = await draw('color', surfaceColor);
    const own = frame(container);
    expect(own?.getAttribute('data-surface')).toBe('colour');
    expect(own?.style.backgroundColor).toBe(surfaceColor);
    expect(own?.className).not.toMatch(/bg-cards-surface/);
    expect(own?.querySelector('[data-sky-phase], [data-part="sheen"]')).toBeNull();
    expect(own?.querySelector('[data-part="edge"]')).not.toBeNull();
  });
});

describe('a narrow week', () => {
  it('4x6 sets the chance of rain aside in a narrow face so the day name keeps its room', async () => {
    setup('4x6', mockClient({ forecast: vi.fn().mockResolvedValue(FULL_FORECAST) }));
    await settle();
    expect(document.querySelector('[class*="@container(max-width:10.6rem)"]')).not.toBeNull();
  });
});

describe('an old saved forecast', () => {
  const keyOf = (key: string) => key;
  const viewAt = (iso: string, forecast: Forecast = FULL_FORECAST, isSample = false) =>
    weatherView({
      forecast,
      place: BAGHDAD,
      savedAt: Date.parse(iso) - 5 * MINUTE,
      now: Date.parse(iso),
      hasFailed: false,
      language: 'en',
      t: keyOf,
      isSample,
    });

  it('starts the hours from now: hours already past are not shown as coming', () => {
    // 16:30 in Baghdad
    const view = viewAt('2026-10-22T13:30:00Z', FORECAST);
    expect(view?.hours.map((hour) => hour.label)).toEqual(['17:00', '18:00']);
  });

  it('starts the days from the place own date: after midnight there, yesterday is not today', () => {
    // 00:30 on 23 October in Baghdad, still 21:30 on the 22nd in UTC
    const view = viewAt('2026-10-22T21:30:00Z');
    expect(view?.today?.high).toBe('29°');
    // Saturday 24 October is the first day after today
    expect(view?.days[0]?.label).toBe('card.weather.day-short.6');
  });

  it('keeps the place own date for a place whose day differs from the device', () => {
    const view = viewAt('2026-10-22T21:30:00Z', { ...FULL_FORECAST, timeZone: 'America/Los_Angeles' });
    expect(view?.today?.high).toBe('33°');
  });

  it('gives nothing when every hour and every day is past, so the card says what it says with no forecast', () => {
    expect(viewAt('2026-11-30T12:00:00Z')).toBeUndefined();
  });

  it('shows the built-in sample whole whatever the date is', () => {
    expect(viewAt('2026-11-30T12:00:00Z', FORECAST, true)?.hours).toHaveLength(FORECAST.hours.length);
  });

  it('draws no forecast when nothing of the saved one is left', async () => {
    const store = createDeviceStore(createMemoryBackend());
    vi.setSystemTime(new Date(NOON.getTime() - 5 * MINUTE));
    store.write(DATA_KEY, { placeKey: placeKeyOf(BAGHDAD), forecast: { ...FORECAST, hours: [], days: [] } }, DATA_VERSION);
    vi.setSystemTime(NOON);
    render(<WeatherCard box={boxOf('4x2', 'en')} client={mockClient()} store={store} />);
    expect(screen.queryByText('31°C')).toBeNull();
  });
});
