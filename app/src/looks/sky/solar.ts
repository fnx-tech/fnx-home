/**
 * Sunrise and sunset worked out on the device from the time zone (plan decision C5): no location, no network.
 *
 * The zone's name gives approximate coordinates from `ZONE_PLACES`; a zone not in the table falls back to a longitude
 * from its UTC offset (15 degrees per hour) and a latitude of 30 degrees north, where most of the visitors live. The
 * sun is worked out with the NOAA low-precision formulas (about a minute of error), which is far finer than the
 * approximation of the place.
 */

export interface Place {
  latitude: number;
  longitude: number;
}

/** Approximate coordinates of a zone's main city. Iraq and its neighbours first, then the zones most visitors use. */
const ZONE_PLACES: Record<string, Place> = {
  'Asia/Baghdad': { latitude: 33.3, longitude: 44.4 },
  'Asia/Kuwait': { latitude: 29.4, longitude: 48 },
  'Asia/Riyadh': { latitude: 24.7, longitude: 46.7 },
  'Asia/Qatar': { latitude: 25.3, longitude: 51.5 },
  'Asia/Bahrain': { latitude: 26.2, longitude: 50.6 },
  'Asia/Dubai': { latitude: 25.2, longitude: 55.3 },
  'Asia/Muscat': { latitude: 23.6, longitude: 58.4 },
  'Asia/Aden': { latitude: 12.8, longitude: 45 },
  'Asia/Tehran': { latitude: 35.7, longitude: 51.4 },
  'Asia/Damascus': { latitude: 33.5, longitude: 36.3 },
  'Asia/Beirut': { latitude: 33.9, longitude: 35.5 },
  'Asia/Amman': { latitude: 31.9, longitude: 35.9 },
  'Asia/Jerusalem': { latitude: 31.8, longitude: 35.2 },
  'Asia/Gaza': { latitude: 31.5, longitude: 34.5 },
  'Asia/Hebron': { latitude: 31.5, longitude: 35.1 },
  'Europe/Istanbul': { latitude: 41, longitude: 29 },
  'Africa/Cairo': { latitude: 30, longitude: 31.2 },
  'Africa/Khartoum': { latitude: 15.6, longitude: 32.5 },
  'Africa/Tripoli': { latitude: 32.9, longitude: 13.2 },
  'Africa/Tunis': { latitude: 36.8, longitude: 10.2 },
  'Africa/Algiers': { latitude: 36.8, longitude: 3.1 },
  'Africa/Casablanca': { latitude: 33.6, longitude: -7.6 },
  'Asia/Karachi': { latitude: 24.9, longitude: 67 },
  'Asia/Kolkata': { latitude: 22.6, longitude: 88.4 },
  'Asia/Shanghai': { latitude: 31.2, longitude: 121.5 },
  'Asia/Tokyo': { latitude: 35.7, longitude: 139.7 },
  'Asia/Singapore': { latitude: 1.3, longitude: 103.8 },
  'Europe/London': { latitude: 51.5, longitude: -0.1 },
  'Europe/Paris': { latitude: 48.9, longitude: 2.4 },
  'Europe/Berlin': { latitude: 52.5, longitude: 13.4 },
  'Europe/Stockholm': { latitude: 59.3, longitude: 18.1 },
  'Europe/Amsterdam': { latitude: 52.4, longitude: 4.9 },
  'Europe/Moscow': { latitude: 55.8, longitude: 37.6 },
  'America/New_York': { latitude: 40.7, longitude: -74 },
  'America/Chicago': { latitude: 41.9, longitude: -87.6 },
  'America/Denver': { latitude: 39.7, longitude: -105 },
  'America/Los_Angeles': { latitude: 34.1, longitude: -118.2 },
  'America/Toronto': { latitude: 43.7, longitude: -79.4 },
  'America/Sao_Paulo': { latitude: -23.6, longitude: -46.6 },
  'Australia/Sydney': { latitude: -33.9, longitude: 151.2 },
  'Pacific/Auckland': { latitude: -36.8, longitude: 174.8 },
};

const FALLBACK_LATITUDE = 30;
const RADIANS = Math.PI / 180;

/** The device's time zone, or UTC when the browser does not say. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

interface ZoneClock {
  year: number;
  month: number;
  day: number;
  /** Hours since local midnight, with the minutes and seconds as a fraction. */
  hour: number;
  /** Minutes the zone is ahead of UTC at this moment. */
  offsetMinutes: number;
}

/** The wall clock of `timeZone` at `date`. */
export function zoneClock(date: Date, timeZone: string): ZoneClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const [year, month, day, hour, minute, second] = [part('year'), part('month'), part('day'), part('hour'), part('minute'), part('second')];
  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const offsetMinutes = Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  return { year, month, day, hour: hour + minute / 60 + second / 3600, offsetMinutes };
}

/** The approximate place of a zone: from the table, or from its UTC offset. */
export function placeOf(timeZone: string, offsetMinutes: number): Place {
  return ZONE_PLACES[timeZone] ?? { latitude: FALLBACK_LATITUDE, longitude: (offsetMinutes / 60) * 15 };
}

export interface SunTimes {
  /** Local hours since midnight. */
  sunrise: number;
  sunset: number;
}

/** Sunrise and sunset on the zone's local day of `date`, in the zone's local hours. */
export function sunTimes(date: Date, timeZone: string): SunTimes {
  const clock = zoneClock(date, timeZone);
  const { latitude, longitude } = placeOf(timeZone, clock.offsetMinutes);
  const dayOfYear = (Date.UTC(clock.year, clock.month - 1, clock.day) - Date.UTC(clock.year, 0, 0)) / 86_400_000;
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const equationOfTime =
    229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const declination =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const lat = latitude * RADIANS;
  const cosHourAngle = Math.cos(90.833 * RADIANS) / (Math.cos(lat) * Math.cos(declination)) - Math.tan(lat) * Math.tan(declination);
  // Near the poles the sun may not rise or set; keep a sliver of day or night so the arc stays drawable.
  const hourAngle = Math.acos(Math.min(0.999, Math.max(-0.999, cosHourAngle))) / RADIANS;
  const noonUtcMinutes = 720 - 4 * longitude - equationOfTime;
  const toLocalHours = (utcMinutes: number) => ((((utcMinutes + clock.offsetMinutes) / 60) % 24) + 24) % 24;
  return { sunrise: toLocalHours(noonUtcMinutes - 4 * hourAngle), sunset: toLocalHours(noonUtcMinutes + 4 * hourAngle) };
}

const LUNAR_MONTH = 29.530588;
/** A known new moon, 6 January 2000 at 18:14 UTC. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** The moon's age at `date` as a share of the lunar month: 0 new, 0.5 full (the same reckoning as the Weather card). */
export function moonPhaseAt(date: Date): number {
  const days = (date.getTime() - NEW_MOON) / 86_400_000;
  return (((days % LUNAR_MONTH) + LUNAR_MONTH) % LUNAR_MONTH) / LUNAR_MONTH;
}
