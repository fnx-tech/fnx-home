/** The time arithmetic of this card: a city's offset from UTC and its date, both read with Intl for a fixed instant (DST-correct). */
export interface Gap {
  /** City minus device, in minutes; positive when the city is ahead. */
  minutes: number;
  /** The city's calendar day compared with the device's: -1 yesterday, 0 same day, 1 tomorrow. */
  day: -1 | 0 | 1;
}

interface Wall {
  /** The wall-clock reading in the zone, as if it were UTC, in whole minutes. */
  minutes: number;
  /** The wall-clock calendar day, as a day count. */
  days: number;
}

function wallClock(at: Date, timeZone: string): Wall {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return { minutes: Math.round(asUtc / 60_000), days: Math.floor(asUtc / 86_400_000) };
}

/** How far `zone` is from `deviceZone` at the instant `at`, and whether its date differs. */
export function gapBetween(at: Date, zone: string, deviceZone: string): Gap {
  const city = wallClock(at, zone);
  const device = wallClock(at, deviceZone);
  return { minutes: city.minutes - device.minutes, day: Math.sign(city.days - device.days) as -1 | 0 | 1 };
}

/** Hours and minutes of an absolute gap; `minus` is the typographic minus (U+2212). */
export function splitGap(minutes: number): { sign: '+' | '−'; hours: number; minutes: number } {
  const abs = Math.abs(minutes);
  return { sign: minutes < 0 ? '−' : '+', hours: Math.floor(abs / 60), minutes: abs % 60 };
}

/** Daytime in `timeZone` at `now`: from 06:00 to before 18:00 on its wall clock. */
export function isDay(now: Date, timeZone: string): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now));
  return hour >= 6 && hour < 18;
}
