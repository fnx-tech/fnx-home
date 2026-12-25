import type { DayForecast, Forecast, HourForecast } from './types';

/** The 4×6 size shows the next day; the smaller sizes take the first hours of it. */
const HOURS_AHEAD = 24;

type Value = number | null | undefined;
type Values = Value[] | undefined;

interface OpenMeteoAnswer {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: Value;
    weather_code?: Value;
    is_day?: Value;
    apparent_temperature?: Value;
    relative_humidity_2m?: Value;
    wind_speed_10m?: Value;
    wind_direction_10m?: Value;
    uv_index?: Value;
    precipitation?: Value;
    wind_gusts_10m?: Value;
    dew_point_2m?: Value;
    pressure_msl?: Value;
    visibility?: Value;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: Values;
    weather_code?: Values;
    is_day?: Values;
    precipitation_probability?: Values;
    uv_index?: Values;
  };
  daily?: {
    time?: string[];
    weather_code?: Values;
    temperature_2m_max?: Values;
    temperature_2m_min?: Values;
    precipitation_probability_max?: Values;
    uv_index_max?: Values;
    sunrise?: (string | null)[];
    sunset?: (string | null)[];
  };
}

/** Open-Meteo sends null for a value it has no data for; the forecast keeps it as undefined. */
const known = <T>(value: T | null | undefined): T | undefined => value ?? undefined;

function isUsableZone(zone: string | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The hour of each day's highest UV index, by date, from the whole hourly list (past hours of today included). */
function uvPeaks(times: string[], uv: Values): Map<string, string> {
  const best = new Map<string, { time: string; value: number }>();
  for (const [index, time] of times.entries()) {
    const value = known(uv?.[index]);
    if (value === undefined || value <= 0) continue;
    const date = time.slice(0, 10);
    const top = best.get(date);
    if (!top || value > top.value) best.set(date, { time, value });
  }
  return new Map([...best].map(([date, { time }]) => [date, time]));
}

/** Turns an Open-Meteo answer into a `Forecast`; throws when the parts the card needs are missing. */
export function parseForecast(answer: unknown): Forecast {
  const raw = answer as OpenMeteoAnswer;
  const { current, hourly, daily } = raw;
  const temperature = known(current?.temperature_2m);
  const currentCode = known(current?.weather_code);
  if (
    current?.time === undefined ||
    temperature === undefined ||
    currentCode === undefined ||
    !hourly?.time ||
    !hourly.temperature_2m ||
    !hourly.weather_code ||
    !daily?.time ||
    !daily.weather_code ||
    !daily.temperature_2m_max ||
    !daily.temperature_2m_min
  ) {
    throw new Error('The weather answer is missing parts.');
  }
  const currentTime = current.time;
  const hours: HourForecast[] = [];
  for (const [index, time] of hourly.time.entries()) {
    // Local ISO times compare as text.
    if (time <= currentTime) continue;
    const hourTemperature = known(hourly.temperature_2m[index]);
    const code = known(hourly.weather_code[index]);
    if (hourTemperature === undefined || code === undefined) continue;
    hours.push({
      time,
      temperature: hourTemperature,
      code,
      isDay: hourly.is_day?.[index] !== 0,
      rainChance: known(hourly.precipitation_probability?.[index]),
    });
    if (hours.length === HOURS_AHEAD) break;
  }
  const peaks = uvPeaks(hourly.time, hourly.uv_index);
  const days: DayForecast[] = [];
  for (const [index, date] of daily.time.entries()) {
    const high = known(daily.temperature_2m_max[index]);
    const low = known(daily.temperature_2m_min[index]);
    const code = known(daily.weather_code[index]);
    if (high === undefined || low === undefined || code === undefined) continue;
    days.push({
      date,
      high,
      low,
      code,
      rainChance: known(daily.precipitation_probability_max?.[index]),
      uvMax: known(daily.uv_index_max?.[index]),
      uvPeak: peaks.get(date),
      sunrise: known(daily.sunrise?.[index]),
      sunset: known(daily.sunset?.[index]),
    });
  }
  return {
    timeZone: isUsableZone(raw.timezone) ? raw.timezone : undefined,
    current: {
      time: currentTime,
      temperature,
      code: currentCode,
      isDay: current.is_day !== 0,
      feelsLike: known(current.apparent_temperature),
      humidity: known(current.relative_humidity_2m),
      windSpeed: known(current.wind_speed_10m),
      windDirection: known(current.wind_direction_10m),
      uvIndex: known(current.uv_index),
      precipitation: known(current.precipitation),
      windGusts: known(current.wind_gusts_10m),
      dewPoint: known(current.dew_point_2m),
      pressure: known(current.pressure_msl),
      visibility: known(current.visibility),
    },
    hours,
    days,
  };
}
