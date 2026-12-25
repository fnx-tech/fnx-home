import { type CalendarSystem, formatLongDate, formatMonthName, formatTime } from '@fenix/ui';

/** The one place this card formats a date or time (UI-W2): Fenix's formatters, Western digits (FT-W3), in the chosen zone. */
export type DateLocale = 'en' | 'ar';

/** Arabic Gregorian dates use the Iraqi names (تموز, not يوليو); English keeps the usual ones. */
const gregorianFor = (locale: DateLocale): CalendarSystem => (locale === 'ar' ? 'iraqi' : 'gregorian');

export interface TimeStyle {
  hour12: boolean;
  locale: DateLocale;
}

export const clock = (date: Date, timeZone: string | undefined, style: TimeStyle): string => formatTime(date, timeZone, style);

/** "14:05" as hour "14" and minute "05"; in 12-hour time "2:05 PM" as "2", "05" and the marker "PM". */
export function timeParts(date: Date, timeZone: string | undefined, style: TimeStyle): { hour: string; minute: string; marker: string } {
  const [hour = '', rest = ''] = clock(date, timeZone, style).split(':');
  return { hour, minute: rest.slice(0, 2), marker: rest.slice(2).trim() };
}

export const hijriLong = (date: Date, locale: DateLocale, timeZone?: string): string => formatLongDate(date, 'hijri', locale, timeZone);

export const hijriMonth = (date: Date, locale: DateLocale, timeZone?: string): string =>
  formatMonthName(date, 'hijri', locale, 'long', timeZone);

export const gregorianMonth = (date: Date, locale: DateLocale, style: 'long' | 'short', timeZone?: string): string =>
  formatMonthName(date, gregorianFor(locale), locale, style, timeZone);

/** The date's numbers in the zone: month 1-12, weekday 0-6 (Sunday), and the clock hands' hour and minute. */
export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** One formatter per zone: the faces ask once a second, and building an Intl formatter is the slow part. */
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

export function zonedParts(date: Date, timeZone?: string): ZonedParts {
  const parts = formatterFor(timeZone).formatToParts(date);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: Math.max(0, WEEKDAYS.indexOf(get('weekday'))),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
  };
}

/**
 * Day, month and year in the order of the language ("July 15, 2026", "15 تموز 2026"), leaving out what the options turn off.
 * `short` gives "Jul 15" in English; Arabic month names have no short form.
 */
export function gregorianDate(
  date: Date,
  locale: DateLocale,
  timeZone: string | undefined,
  show: { day: boolean; month: boolean; year: boolean },
  style: 'long' | 'short' = 'long',
): string {
  const p = zonedParts(date, timeZone);
  const month = show.month ? gregorianMonth(date, locale, locale === 'ar' ? 'long' : style, timeZone) : '';
  const day = show.day ? String(p.day) : '';
  const year = show.year ? String(p.year) : '';
  if (locale === 'ar') return [day, month, year].filter(Boolean).join(' ');
  const head = [month, day].filter(Boolean).join(' ');
  return year ? (head ? `${head}, ${year}` : year) : head;
}
