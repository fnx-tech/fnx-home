import type { Forecast } from '../../platform/weather/types';
import { conditionOf, type SkyWeather } from './conditions';

export type SkyPhase = 'night' | 'dawn' | 'day' | 'dusk';

/** A point in the card's sky, as shares of its width and height from the top-left corner. */
export interface SkyPoint {
  x: number;
  y: number;
}

/** What the card's sky draws at one moment (`WeatherSky.tsx`); plain values only. */
export interface WeatherSkyScene {
  /** The sky is between two phases: `from` is drawn whole and `to` over it at `blend` (0 to 1). */
  from: SkyPhase;
  to: SkyPhase;
  blend: number;
  /** The sun while it is up, warm near the horizon. */
  sun: (SkyPoint & { isLow: boolean }) | undefined;
  /** The moon between sunset and sunrise, with its phase: 0 new, 0.5 full. */
  moon: (SkyPoint & { phase: number }) | undefined;
  /** How much the stars show, 0 to 1: full at night, less in twilight and behind clouds, none in the day. */
  stars: number;
  weather: SkyWeather;
}

/** Used when the forecast has no sunrise or sunset for the day. */
const FALLBACK_SUNRISE = 6;
const FALLBACK_SUNSET = 18;
/** The mean length of a lunar month in days, and a new moon to count from (6 January 2000, 18:14 UTC). */
const LUNAR_MONTH = 29.530588;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

/** The local calendar date ("YYYY-MM-DD") and hours since midnight of `now` in `timeZone` (the device's when unknown). */
function localClock(now: number, timeZone: string | undefined): { date: string; hour: number } {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { ...options, timeZone }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', options).formatToParts(now);
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '0';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) + Number(part('minute')) / 60 };
}

/** The moon's phase at `now`: its age as a share of the lunar month, 0 new, 0.5 full. */
export function moonPhaseAt(now: number): number {
  return (((((now - NEW_MOON) / DAY_MS) % LUNAR_MONTH) + LUNAR_MONTH) % LUNAR_MONTH) / LUNAR_MONTH;
}

/** Hours since midnight of a local ISO time, "2026-10-22T06:01" gives 6.02. */
function hoursOf(time: string | undefined): number | undefined {
  if (!time) return undefined;
  const hour = Number(time.slice(11, 13));
  const minute = Number(time.slice(14, 16));
  return Number.isNaN(hour) || Number.isNaN(minute) ? undefined : hour + minute / 60;
}

/** The phases through the day, each holding from one hour to the next, set against the day's sunrise and sunset. */
function phaseAt(hour: number, sunrise: number, sunset: number): { from: SkyPhase; to: SkyPhase; blend: number } {
  const marks: [number, SkyPhase][] = [
    [sunrise - 1.2, 'night'],
    [sunrise - 0.3, 'dawn'],
    [sunrise + 0.7, 'dawn'],
    [sunrise + 1.7, 'day'],
    [sunset - 1.5, 'day'],
    [sunset - 0.4, 'dusk'],
    [sunset + 0.4, 'dusk'],
    [sunset + 1.3, 'night'],
  ];
  for (let i = 0; i < marks.length - 1; i++) {
    const [start, from] = marks[i] ?? [0, 'night'];
    const [end, to] = marks[i + 1] ?? [24, 'night'];
    if (hour >= start && hour < end && end > start) return { from, to, blend: (hour - start) / (end - start) };
  }
  // Outside the marks (or a day too short for them, near the poles) the sky is plainly night or day.
  const isUp = hour >= sunrise && hour < sunset;
  return { from: isUp ? 'day' : 'night', to: isUp ? 'day' : 'night', blend: 0 };
}

/** A point on an arc from the start-low corner, over the top, to the end-low corner: 0 rising, 1 setting. */
function arcPoint(progress: number, top: number): SkyPoint {
  return { x: 0.12 + 0.76 * progress, y: 0.82 - (0.82 - top) * Math.sin(Math.PI * progress) };
}

/** How much the stars still show through each kind of sky. */
const STARS_THROUGH: Record<SkyWeather, number> = {
  clear: 1,
  few: 0.8,
  partly: 0.5,
  overcast: 0,
  fog: 0,
  drizzle: 0,
  rain: 0,
  snow: 0,
  storm: 0,
};

/**
 * The card's sky at `now`, at the forecast's place: the phase of the day from that day's real sunrise and sunset,
 * the sun or the moon on its arc, the stars, and the clouds of the weather now.
 */
export function weatherSkyAt(now: number, forecast: Forecast | undefined): WeatherSkyScene {
  const { date, hour } = localClock(now, forecast?.timeZone);
  const day = forecast?.days.find((d) => d.date === date) ?? forecast?.days[0];
  const sunrise = hoursOf(day?.sunrise) ?? FALLBACK_SUNRISE;
  const sunset = hoursOf(day?.sunset) ?? FALLBACK_SUNSET;
  const weather = forecast ? conditionOf(forecast.current.code, forecast.current.isDay).sky : 'clear';
  const { from, to, blend } = phaseAt(hour, sunrise, sunset);

  const isUp = hour >= sunrise && hour <= sunset && sunset > sunrise;
  const dayProgress = isUp ? (hour - sunrise) / (sunset - sunrise) : 0;
  const nightLength = 24 - sunset + sunrise;
  const nightProgress = isUp ? 0 : ((hour < sunrise ? hour + 24 : hour) - sunset) / nightLength;
  const share = (phase: SkyPhase) => (from === phase ? 1 - blend : 0) + (to === phase ? blend : 0);
  const darkness = share('night') + 0.3 * (share('dawn') + share('dusk'));

  return {
    from,
    to,
    blend,
    sun: isUp ? { ...arcPoint(dayProgress, 0.2), isLow: dayProgress < 0.14 || dayProgress > 0.86 } : undefined,
    moon: isUp
      ? undefined
      : {
          ...arcPoint(nightProgress, 0.24),
          phase: moonPhaseAt(now),
        },
    stars: Math.min(1, darkness) * STARS_THROUGH[weather],
    weather,
  };
}
