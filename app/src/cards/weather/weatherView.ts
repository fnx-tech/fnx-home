import { formatTimeAgo } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import { findCity } from '../../platform/places/places';
import type { Forecast } from '../../platform/weather/types';
import { conditionOf } from './conditions';
import {
  compassPoint,
  DEGREES_UNIT,
  degrees,
  hourLabel,
  kilometres,
  moonPhaseNumber,
  percent,
  shortDegrees,
  weekdayNumber,
  whole,
} from './format';
import { REFRESH_MS, type StoredPlace } from './stored';
import { moonPhaseAt } from './weatherScene';

const PREFIX = 'card.weather.';
/** How many hours the large size shows, and how many days after today. */
const LARGE_HOURS = 6;
const LARGE_DAYS = 3;
/** The 4×6 size: one hour in three of the next 18 (six entries over 15 hours), and the seven days after today. */
const TALL_HOURS = 18;
const TALL_HOUR_STEP = 3;
const TALL_DAYS = 7;

/** One measured value with its name: "Humidity 22%". */
export interface WeatherFact {
  id: 'feels-like' | 'wind' | 'humidity' | 'rain' | 'uv' | 'gusts' | 'dew-point' | 'pressure' | 'visibility';
  label: string;
  value: string;
}

export interface WeatherHour {
  label: string;
  /** The hour alone, for the 4×6's narrow columns: "15". */
  short: string;
  temperature: string;
  icon: string;
  condition: string;
  rain: string | undefined;
}

export interface WeatherDay {
  label: string;
  condition: string;
  icon: string;
  high: string;
  low: string;
  rain: string | undefined;
}

export interface WeatherView {
  placeName: string;
  /** The temperature now ("31°C"), and its number and unit apart for the large figure ("31", "°C"). */
  now: { temperature: string; value: string; unit: string; condition: string; icon: string };
  /** Today's high and low, with the words for them read aloud: "High 33°C". */
  today: { high: string; low: string; highLabel: string; lowLabel: string } | undefined;
  /** The middle size's four facts: feels-like, wind, humidity, today's chance of rain. A value the service left out is not listed. */
  facts: WeatherFact[];
  /** The large size's extra fact: the UV index now. */
  uv: WeatherFact | undefined;
  /** The 4×6 size's second row of facts: wind gusts, dew point, pressure at sea level, visibility. */
  air: WeatherFact[];
  /** The hour of today's highest UV index: "UV peak 12:00". */
  uvPeak: { label: string; time: string } | undefined;
  /** The moon's phase today, in words. */
  moon: { label: string; phase: string };
  /** Where the wind blows to, in degrees (the arrow points that way), and the word for where it comes from. */
  wind: { towards: number; from: string } | undefined;
  /** Today's sunrise and sunset, 24-hour, with their words. */
  sun: { rise: string; set: string; riseLabel: string; setLabel: string } | undefined;
  hours: WeatherHour[];
  days: WeatherDay[];
  /** The 4×6 size's six entries, one every three hours over the next 15. */
  dayAhead: WeatherHour[];
  /** The 4×6 size's seven days after today, with the weekday's full name. */
  week: WeatherDay[];
  labels: { useLocation: string; locating: string; rainChance: string };
  status: {
    /** "Updated 5 min ago". */
    updated: string;
    /** "Could not update", when the last try failed. */
    failed: string | undefined;
    /** True when the data is older than the refresh time or the last try failed. */
    needsAttention: boolean;
  };
}

interface WeatherViewInput {
  forecast: Forecast;
  place: StoredPlace;
  /** When the forecast was fetched, in milliseconds. */
  savedAt: number;
  /** The current time, in milliseconds. */
  now: number;
  hasFailed: boolean;
  language: Language;
  t: (key: string) => string;
  /** True for the built-in sample: its fixed dates are shown whole, never trimmed to the clock. */
  isSample?: boolean;
}

/** The place's own date and time now, "YYYY-MM-DDTHH:MM", read in `timeZone` (the device's when unknown). */
function placeClock(now: number, timeZone: string | undefined): string {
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
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
}

/** A chance of rain worth showing: none below 10%, so a dry forecast stays quiet. */
function rainOf(chance: number | undefined): string | undefined {
  return chance !== undefined && chance >= 10 ? percent(chance) : undefined;
}

/**
 * The words and formatted values every size of the card shows (UI-K3c); a size picks the parts it needs. Hours already past and days
 * before the place's own date are left out; undefined when nothing of the forecast is left.
 */
export function weatherView({
  forecast,
  place,
  savedAt,
  now,
  hasFailed,
  language,
  t,
  isSample,
}: WeatherViewInput): WeatherView | undefined {
  const { current } = forecast;
  const condition = conditionOf(current.code, current.isDay);
  const clock = isSample ? undefined : placeClock(now, forecast.timeZone);
  const date = clock?.slice(0, 10);
  const hours = clock === undefined ? forecast.hours : forecast.hours.filter((hour) => hour.time > clock);
  const days = date === undefined ? forecast.days : forecast.days.filter((day) => day.date >= date);
  if (hours.length === 0 && days.length === 0) return undefined;
  const today = days[0] && (date === undefined || days[0].date === date) ? days[0] : undefined;
  const after = today ? days.slice(1) : days;
  const when = formatTimeAgo(savedAt, language, new Date(now));
  const fact = (id: WeatherFact['id'], value: string | undefined): WeatherFact[] =>
    value === undefined ? [] : [{ id, label: t(`${PREFIX}${id}`), value }];
  const speed = (value: number | undefined) => (value === undefined ? undefined : t(`${PREFIX}speed`).replace('{n}', whole(value)));
  const wind = speed(current.windSpeed);
  const hourOf = (hour: Forecast['hours'][number]): WeatherHour => {
    const hourCondition = conditionOf(hour.code, hour.isDay);
    return {
      label: hourLabel(hour.time),
      short: hourLabel(hour.time).slice(0, 2),
      temperature: shortDegrees(hour.temperature),
      icon: hourCondition.icon,
      condition: t(hourCondition.word),
      rain: rainOf(hour.rainChance),
    };
  };
  const dayOf = (day: Forecast['days'][number], names: 'day' | 'day-short'): WeatherDay => {
    const dayCondition = conditionOf(day.code, true);
    return {
      label: t(`${PREFIX}${names}.${weekdayNumber(day.date)}`),
      condition: t(dayCondition.word),
      icon: dayCondition.icon,
      high: shortDegrees(day.high),
      low: shortDegrees(day.low),
      rain: rainOf(day.rainChance),
    };
  };
  return {
    placeName: place.kind === 'city' ? (findCity(place.cityId)?.name[language] ?? '') : t(`${PREFIX}place.device`),
    now: {
      temperature: degrees(current.temperature),
      value: whole(current.temperature),
      unit: DEGREES_UNIT,
      condition: t(condition.word),
      icon: condition.icon,
    },
    today: today && {
      high: shortDegrees(today.high),
      low: shortDegrees(today.low),
      highLabel: t(`${PREFIX}high`),
      lowLabel: t(`${PREFIX}low`),
    },
    facts: [
      ...fact('feels-like', current.feelsLike === undefined ? undefined : shortDegrees(current.feelsLike)),
      ...fact('wind', wind),
      ...fact('humidity', current.humidity === undefined ? undefined : percent(current.humidity)),
      ...fact('rain', today?.rainChance === undefined ? undefined : percent(today.rainChance)),
    ],
    uv: fact('uv', current.uvIndex === undefined ? undefined : whole(current.uvIndex))[0],
    air: [
      ...fact('gusts', speed(current.windGusts)),
      ...fact('dew-point', current.dewPoint === undefined ? undefined : shortDegrees(current.dewPoint)),
      ...fact('pressure', current.pressure === undefined ? undefined : t(`${PREFIX}hpa`).replace('{n}', whole(current.pressure))),
      ...fact('visibility', current.visibility === undefined ? undefined : t(`${PREFIX}km`).replace('{n}', kilometres(current.visibility))),
    ],
    uvPeak: today?.uvPeak ? { label: t(`${PREFIX}uv-peak`), time: hourLabel(today.uvPeak) } : undefined,
    moon: { label: t(`${PREFIX}moon`), phase: t(`${PREFIX}moon.${moonPhaseNumber(moonPhaseAt(now))}`) },
    wind:
      current.windDirection === undefined
        ? undefined
        : { towards: (current.windDirection + 180) % 360, from: t(`${PREFIX}from.${compassPoint(current.windDirection)}`) },
    sun:
      today?.sunrise && today.sunset
        ? {
            rise: hourLabel(today.sunrise),
            set: hourLabel(today.sunset),
            riseLabel: t(`${PREFIX}sunrise`),
            setLabel: t(`${PREFIX}sunset`),
          }
        : undefined,
    hours: hours.slice(0, LARGE_HOURS).map(hourOf),
    days: after.slice(0, LARGE_DAYS).map((day) => dayOf(day, 'day-short')),
    dayAhead: hours
      .slice(0, TALL_HOURS)
      .filter((_, index) => index % TALL_HOUR_STEP === 0)
      .map(hourOf),
    week: after.slice(0, TALL_DAYS).map((day) => dayOf(day, 'day')),
    labels: {
      useLocation: t(`${PREFIX}use-location`),
      locating: t(`${PREFIX}locating`),
      rainChance: t(`${PREFIX}rain`),
    },
    status: {
      updated: t(`${PREFIX}updated`).replace('{when}', language === 'en' ? when.toLowerCase() : when),
      failed: hasFailed ? t(`${PREFIX}failed`) : undefined,
      needsAttention: hasFailed || now - savedAt >= REFRESH_MS,
    },
  };
}
