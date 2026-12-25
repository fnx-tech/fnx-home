import { describe, expect, it, vi } from 'vitest';
import { createOpenMeteoClient } from './openMeteoClient';
import { parseForecast } from './parseForecast';

const ANSWER = {
  timezone: 'Asia/Baghdad',
  current: {
    time: '2026-10-22T14:15',
    temperature_2m: 31.4,
    weather_code: 1,
    is_day: 1,
    apparent_temperature: 30.2,
    relative_humidity_2m: 22,
    wind_speed_10m: 14.5,
    wind_direction_10m: 315,
    uv_index: 5.1,
    precipitation: 0,
    wind_gusts_10m: 31.2,
    dew_point_2m: 6.4,
    pressure_msl: 1012.3,
    visibility: 24140,
  },
  hourly: {
    time: ['2026-10-22T13:00', '2026-10-22T14:00', '2026-10-22T15:00', '2026-10-22T16:00'],
    temperature_2m: [30, 31, 32, 31],
    weather_code: [1, 1, 2, 3],
    is_day: [1, 1, 1, 1],
    precipitation_probability: [0, 0, 10, null],
    uv_index: [6.1, 5.4, 3.2, null],
  },
  daily: {
    time: ['2026-10-22', '2026-10-23'],
    weather_code: [1, 3],
    temperature_2m_max: [33, 30],
    temperature_2m_min: [18, 17],
    precipitation_probability_max: [5, 40],
    uv_index_max: [6.2, 4],
    sunrise: ['2026-10-22T06:01', '2026-10-23T06:02'],
    sunset: ['2026-10-22T17:21', '2026-10-23T17:20'],
  },
};

describe('the Open-Meteo client', () => {
  it('keeps only the hours after the current time and maps the raw values', () => {
    const forecast = parseForecast(ANSWER);
    expect(forecast.hours.map((h) => h.time)).toEqual(['2026-10-22T15:00', '2026-10-22T16:00']);
    expect(forecast.hours.map((h) => h.rainChance)).toEqual([10, undefined]);
    expect(forecast.days[0]).toEqual({
      date: '2026-10-22',
      high: 33,
      low: 18,
      code: 1,
      rainChance: 5,
      uvMax: 6.2,
      uvPeak: '2026-10-22T13:00',
      sunrise: '2026-10-22T06:01',
      sunset: '2026-10-22T17:21',
    });
    expect(forecast.current).toEqual({
      time: '2026-10-22T14:15',
      temperature: 31.4,
      code: 1,
      isDay: true,
      feelsLike: 30.2,
      humidity: 22,
      windSpeed: 14.5,
      windDirection: 315,
      uvIndex: 5.1,
      precipitation: 0,
      windGusts: 31.2,
      dewPoint: 6.4,
      pressure: 1012.3,
      visibility: 24140,
    });
    expect(forecast.days[1]?.uvPeak).toBeUndefined();
    expect(forecast.timeZone).toBe('Asia/Baghdad');
  });

  it('reads the extra values as undefined when the service leaves them out', () => {
    const { apparent_temperature: _, ...plain } = ANSWER.current;
    const forecast = parseForecast({ ...ANSWER, current: plain, daily: { ...ANSWER.daily, sunrise: undefined } });
    expect(forecast.current.feelsLike).toBeUndefined();
    expect(forecast.days[0]?.sunrise).toBeUndefined();
  });

  it('keeps the next 24 hours at most', () => {
    const times = Array.from(
      { length: 30 },
      (_, n) => `2026-10-${22 + Math.floor((15 + n) / 24)}T${String((15 + n) % 24).padStart(2, '0')}:00`,
    );
    const hourly = { time: times, temperature_2m: times.map(() => 20), weather_code: times.map(() => 0) };
    const forecast = parseForecast({ ...ANSWER, hourly });
    expect(forecast.hours).toHaveLength(24);
    expect(forecast.hours[0]?.time).toBe('2026-10-22T15:00');
  });

  it('rejects an answer with parts missing', () => {
    expect(() => parseForecast({ current: ANSWER.current })).toThrow();
  });

  it('asks Open-Meteo for the planned fields through the fetcher it is given', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ANSWER });
    const client = createOpenMeteoClient({ fetcher });
    await client.forecast({ latitude: 33.3152, longitude: 44.3661 });
    const url = new URL(String(fetcher.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('forecast_days')).toBe('8');
    expect(url.searchParams.get('current')?.split(',')).toEqual(
      expect.arrayContaining([
        'apparent_temperature',
        'relative_humidity_2m',
        'wind_speed_10m',
        'wind_direction_10m',
        'uv_index',
        'wind_gusts_10m',
        'dew_point_2m',
        'pressure_msl',
        'visibility',
      ]),
    );
    expect(url.searchParams.get('hourly')?.split(',')).toEqual(expect.arrayContaining(['precipitation_probability', 'uv_index']));
    expect(url.searchParams.get('daily')?.split(',')).toEqual(
      expect.arrayContaining(['precipitation_probability_max', 'uv_index_max', 'sunrise', 'sunset']),
    );
    expect(url.searchParams.get('latitude')).toBe('33.3152');
  });

  it('rejects when the service answers with an error', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(createOpenMeteoClient({ fetcher }).forecast({ latitude: 1, longitude: 2 })).rejects.toThrow();
  });

  it('locates through the geolocation it is given, and rejects on refusal', async () => {
    const allowed = {
      getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 36.2, longitude: 44 } } as GeolocationPosition),
    };
    await expect(createOpenMeteoClient({ geolocation: allowed }).locate()).resolves.toEqual({ latitude: 36.2, longitude: 44 });
    const refused = {
      getCurrentPosition: (_: PositionCallback, no?: PositionErrorCallback | null) =>
        no?.({ message: 'denied' } as GeolocationPositionError),
    };
    await expect(createOpenMeteoClient({ geolocation: refused }).locate()).rejects.toThrow('denied');
  });
});
