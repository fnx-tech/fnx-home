import type { Face } from './options';

/** Two squares tall or more is the tall rectangle (face over information). */
export const isTall = (w: number, h: number): boolean => h >= 2 * w;

/** Two squares wide or more is the wide rectangle (face beside the information, on the start side). */
export const isWide = (w: number, h: number): boolean => w >= 2 * h;

/** The digital face is laid out once in a square of at least `FACE_SIDE`, which widens by `DATE_CHAR` per character of the date plus `DATE_PAD`. */
export const FACE_SIDE = 170;
export const DATE_CHAR = 10;
export const DATE_PAD = 24;
/** The date is set in the lg size, 18 px at the layout's own scale; it is drawn only where the scale keeps it at `MIN_DATE_FONT` px or more. */
const DATE_FONT = 18;
export const MIN_DATE_FONT = 9;
/** The longest short date with all four parts, in characters: "Wed, Sep 30, 2026". */
const LONGEST_EN_DATE = 18;
/** Arabic sets the weekday on one line and the date under it. Longest date line: "30 كانون الثاني 2026"; without the year: "30 كانون الثاني". */
const LONGEST_AR_DATE = 20;
const LONGEST_AR_DAY_MONTH = 15;

/** What a digital square writes: the whole date, the day and month only (Arabic, where the year does not fit), or no date. */
export type DateLevel = 'full' | 'dayMonth' | 'none';

const readable = (box: { width: number; height: number }, chars: number): boolean =>
  (Math.min(box.width, box.height) / Math.max(FACE_SIDE, chars * DATE_CHAR + DATE_PAD)) * DATE_FONT >= MIN_DATE_FONT;

/** The size is 0 by 0 until it is measured and where there is no layout (jsdom): the whole date is then kept. */
export function dateLevel(box: { width: number; height: number }, locale: 'en' | 'ar'): DateLevel {
  if (box.width === 0) return 'full';
  if (locale === 'en') return readable(box, LONGEST_EN_DATE) ? 'full' : 'none';
  if (readable(box, LONGEST_AR_DATE)) return 'full';
  return readable(box, LONGEST_AR_DAY_MONTH) ? 'dayMonth' : 'none';
}

/** The elegant face is drawn in 100 units; its day and weekday are set at `RING_DATE_FONT` of them. */
export const RING_SIDE = 100;
export const RING_DATE_FONT = 8.5;

/** The elegant square's day and weekday, kept where they are set at `MIN_DATE_FONT` px or more (106 px boxes and up); unmeasured, kept. */
export function ringDateFits({ width, height }: { width: number; height: number }): boolean {
  if (width === 0) return true;
  return (Math.min(width, height) / RING_SIDE) * RING_DATE_FONT >= MIN_DATE_FONT;
}

export type ShowKey = 'showWeekday' | 'showDay' | 'showMonth' | 'showYear';

/**
 * The Show switches that change something for a face in a box. A rectangle writes them all in its information area; a
 * square has no such area: the digital face carries the date when it fits (in Arabic without the year where only that
 * much fits), the elegant face only the weekday and day when they fit, the classic and analog dials nothing.
 */
export function liveShowKeys(
  face: Face,
  box: { w: number; h: number; width: number; height: number },
  locale: 'en' | 'ar',
): readonly ShowKey[] {
  if (isTall(box.w, box.h) || isWide(box.w, box.h)) return ['showWeekday', 'showDay', 'showMonth', 'showYear'];
  if (face === 'digital') {
    const level = dateLevel(box, locale);
    if (level === 'full') return ['showWeekday', 'showDay', 'showMonth', 'showYear'];
    return level === 'dayMonth' ? ['showWeekday', 'showDay', 'showMonth'] : [];
  }
  if (face === 'ring') return ringDateFits(box) ? ['showWeekday', 'showDay'] : [];
  return [];
}
