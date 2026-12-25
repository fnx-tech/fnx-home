import { formatTime } from '@fenix/ui';
import type { PrayerDay, PrayerId } from './compute';

export interface PrayerRowView {
  id: PrayerId;
  name: string;
  /** 24-hour, Western digits (FT-W3). */
  time: string;
  isNext: boolean;
  /** Its time has already come today. */
  passed: boolean;
}

export interface PrayerView {
  rows: PrayerRowView[];
  /** The next prayer; after Isha it is tomorrow's Fajr, which no row of today marks. */
  next: PrayerRowView;
  /** The prayer whose time it is now: the last one that has come today, or last night's Isha before Fajr. */
  current: PrayerId;
  /** The short form: "in 2 hr 5 min", "in 53 min"; Arabic spells the units out. */
  countdown: string;
  /** The full form for screen readers: "in 2 hours 53 minutes"; Arabic «بعد ساعتين و53 دقيقة». */
  countdownLong: string;
  /** How far `now` is from the previous prayer to the next one, 0 to 100. */
  progress: number;
  placeName: string;
}

export interface PrayerViewInput {
  day: PrayerDay;
  now: Date;
  /** The place's zone; the device's when undefined. */
  timeZone: string | undefined;
  /** The city's name in the page language, or the word for the device. */
  placeName: string;
  t: (key: string) => string;
  /** The page language, for the unit words of the countdown and the plural forms of its long form. */
  language?: string;
}

/** "in 2 hr 53 min", "in 1 hr", "in 53 min", digits Western (FT-W3). Arabic has no short unit words a reader would print, and Intl's long ones stay nominative after «بعد» («بعد ساعتان»), so Arabic takes the spelled-out form. */
function countdownText(totalMinutes: number, language: string, t: (key: string) => string): string {
  if (language === 'ar') return countdownLongText(totalMinutes, language, t);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const unit = (n: number, name: 'hour' | 'minute') =>
    new Intl.NumberFormat(`${language}-u-nu-latn`, { style: 'unit', unit: name, unitDisplay: 'short' }).format(n);
  const parts = [hours > 0 ? unit(hours, 'hour') : '', hours === 0 || minutes > 0 ? unit(minutes, 'minute') : ''].filter(Boolean);
  return t('card.prayer-times.countdown').replace('{value}', parts.join(' '));
}

/** The counted unit in the plural form the language needs; the word's own key may leave out "{n}" ("ساعتين"). */
export function counted(unit: 'hours' | 'minutes', n: number, language: string, t: (key: string) => string): string {
  const base = `card.prayer-times.${unit}-long`;
  const key = `${base}.${new Intl.PluralRules(language).select(n)}`;
  const text = t(key);
  return (text === key ? t(`${base}.other`) : text).replace('{n}', String(n));
}

/** "in 2 hours 53 minutes", «بعد ساعتين و53 دقيقة»: the same gap as the short form, spelled out. */
function countdownLongText(totalMinutes: number, language: string, t: (key: string) => string): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hourPart = hours > 0 ? counted('hours', hours, language, t) : '';
  const minutePart = hours === 0 || minutes > 0 ? counted('minutes', minutes, language, t) : '';
  const value =
    hourPart && minutePart
      ? t('card.prayer-times.countdown-long-join').replace('{hours}', hourPart).replace('{minutes}', minutePart)
      : hourPart || minutePart;
  return t('card.prayer-times.countdown').replace('{value}', value);
}

/** Before Fajr the previous prayer is last night's Isha, taken as today's a day earlier. */
function progressOf(day: PrayerDay, now: Date): number {
  const last = day.list[day.list.length - 1];
  const before = day.list.filter((moment) => moment.time.getTime() <= now.getTime()).pop();
  const start = before ? before.time.getTime() : (last?.time.getTime() ?? now.getTime()) - 86_400_000;
  const span = day.next.time.getTime() - start;
  return span > 0 ? Math.min(100, Math.max(0, ((now.getTime() - start) / span) * 100)) : 0;
}

/** The words and formatted values every size needs, as one plain object (UI-K3c). */
export function prayerView({ day, now, timeZone, placeName, t, language = 'en' }: PrayerViewInput): PrayerView {
  const row = (id: PrayerId, time: Date, isNext: boolean): PrayerRowView => ({
    id,
    name: t(`card.prayer-times.${id}`),
    time: formatTime(time, timeZone, { hour12: false }),
    isNext,
    passed: time.getTime() <= now.getTime(),
  });
  const rows = day.list.map((moment) => row(moment.id, moment.time, moment.time.getTime() === day.next.time.getTime()));
  const next = rows.find((r) => r.isNext) ?? row(day.next.id, day.next.time, true);
  const minutes = Math.max(0, Math.ceil((day.next.time.getTime() - now.getTime()) / 60_000));
  const countdown = countdownText(minutes, language, t);
  const current = rows.filter((r) => r.passed).pop()?.id ?? 'isha';
  const countdownLong = countdownLongText(minutes, language, t);
  return { rows, next, current, countdown, countdownLong, progress: progressOf(day, now), placeName };
}
