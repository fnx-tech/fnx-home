import { Text, useReducedMotion } from '@fenix/ui';
import type { ReactNode } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import { findCity } from '../../platform/places/places';
import { useNow } from '../../platform/time/useNow';
import { AnalogFace, epochSeconds } from './AnalogFace';
import { DigitalFace, TILE_ROUND } from './DigitalFace';
import { type DateLocale, gregorianDate, hijriLong, timeParts, zonedParts } from './format';
import { type ClockOptions, readOptions, showsSeconds, zoneOf } from './options';
import { RingFace } from './RingFace';
import { dateLevel, isTall, isWide, ringDateFits } from './shape';

const PREFIX = 'card.clock.';

/** The information is laid out once in a square as wide as its longest line, and scaled with the card like the faces. */
const INFO_SIDE = 150;

/** Centred under the face in the tall rectangle; set to the start (right in Arabic) beside it in the wide one. */
function Info({ beside, children }: { beside: boolean; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: a frame for real text, which screen readers read as it is
    <svg viewBox={`0 0 ${INFO_SIDE} ${INFO_SIDE}`} className="aspect-square h-full max-h-full max-w-full" data-part="info">
      <foreignObject x={0} y={0} width={INFO_SIDE} height={INFO_SIDE}>
        <div
          className={`flex h-full w-full flex-col justify-center gap-1 ${beside ? 'items-start ps-2 text-start' : 'items-center text-center'}`}
        >
          {children}
        </div>
      </foreignObject>
    </svg>
  );
}

/**
 * The rectangle's own background, drawn behind the face and the information (never the card behind it): a tile with the
 * digital tile's corner for the digital and classic faces, a capsule that follows the round dial for the analog and elegant
 * ones. Percent corners keep the shape at any size; a picked colour (the visitor's own, B1 a2, FT-C7 b) replaces the fill.
 */
function Backdrop({ face, dial, wide }: { face: ClockOptions['face']; dial?: string; wide: boolean }) {
  // A percent corner is a share of the width; the wide rectangle's short side is half its width, so its share halves.
  const share = (face === 'modern' || face === 'ring' ? 0.5 : TILE_ROUND) * (wide ? 0.5 : 1);
  const round = `${share * 100}%`;
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-sm" data-part="backdrop">
      <rect
        x={0.5}
        y={0.5}
        rx={round}
        strokeWidth={1}
        strokeOpacity={0.14}
        style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)', fill: dial }}
        className="fill-cards-surface stroke-text"
        data-dial={dial ? 'colour' : 'own'}
      />
    </svg>
  );
}

/** "Wed, Jul 15" in English; "الأربعاء 15 تموز" in Arabic. Either half may be turned off. */
const joinShort = (weekday: string, date: string, locale: DateLocale): string =>
  [weekday, date].filter(Boolean).join(locale === 'en' ? ', ' : ' ');

export function ClockCard({ box }: { box: CardBox<ClockOptions> }) {
  const size = useBoxSize();
  const options = readOptions(box.options);
  const now = useNow(showsSeconds(options.face), box.preview);
  const reduced = useReducedMotion();
  // Fenix's date formatters know English and Arabic; any other language shows its dates in English
  const locale: DateLocale = box.language === 'ar' ? 'ar' : 'en';
  const zone = zoneOf(options);
  const style = { hour12: options.hour12, locale };
  const parts = zonedParts(now, zone);
  const time = timeParts(now, zone, style);
  const label = time.marker ? `${time.hour}:${time.minute} ${time.marker}` : `${time.hour}:${time.minute}`;
  const tall = isTall(box.w, box.h);
  const wide = !tall && isWide(box.w, box.h);
  const rectangle = tall || wide;
  // The surface Colour wins over the clock's own face colour; Transparent draws no fill at all.
  const clear = box.surface === 'transparent';
  const dial = clear ? undefined : ((box.surface === 'color' ? box.surfaceColor : undefined) ?? (options.faceColor || undefined));

  const anyDate = options.showDay || options.showMonth || options.showYear;
  const weekday = rectangle && options.showWeekday ? box.t(`${PREFIX}weekday-${parts.weekday}`) : '';
  const longDate = rectangle
    ? gregorianDate(now, locale, zone, { day: options.showDay, month: options.showMonth, year: options.showYear })
    : '';
  const hijri = rectangle && anyDate ? hijriLong(now, locale, zone) : '';
  const place = rectangle ? (findCity(options.place)?.name[locale] ?? '') : '';
  // The rectangle with something to say draws the face over the information on one backdrop; otherwise the face stands alone.
  const framed = Boolean(weekday || longDate || hijri || place);

  // A square has no information area: only the digital face carries a date, and only where the box is big enough to read it.
  // Arabic writes the weekday on one line and the date under it, and drops the year first where that is all that fits.
  const level = rectangle || options.face !== 'digital' ? 'none' : dateLevel(size, locale);
  const squareDay = { day: options.showDay, month: options.showMonth, year: options.showYear && level === 'full' };
  let shortWeekday = '';
  let shortDate = '';
  if (level !== 'none' && locale === 'ar') {
    shortWeekday = options.showWeekday ? box.t(`${PREFIX}weekday-${parts.weekday}`) : '';
    shortDate = gregorianDate(now, locale, zone, squareDay);
  } else if (level !== 'none') {
    shortDate = joinShort(
      options.showWeekday ? box.t(`${PREFIX}weekday-short-${parts.weekday}`) : '',
      gregorianDate(now, locale, zone, squareDay, 'short'),
      locale,
    );
  }

  // The elegant square keeps its day and weekday only where they read; a rectangle repeats them beside the face anyway.
  const ringDate = rectangle || ringDateFits(size);

  let face: ReactNode;
  if (options.face === 'digital') {
    face = (
      <DigitalFace
        time={`${time.hour}:${time.minute}`}
        marker={time.marker}
        date={shortDate}
        weekday={shortWeekday}
        dial={dial}
        bare={framed}
        clear={clear}
      />
    );
  } else if (options.face === 'ring') {
    face = (
      <RingFace
        hour={time.hour}
        minute={time.minute}
        marker={time.marker}
        day={ringDate && options.showDay ? String(parts.day) : ''}
        weekday={ringDate && options.showWeekday ? box.t(`${PREFIX}weekday-short-${parts.weekday}`) : ''}
        seconds={epochSeconds(now)}
        label={label}
        dial={dial}
        clear={clear}
      />
    );
  } else {
    face = (
      <AnalogFace
        kind={options.face}
        hour={parts.hour}
        minute={parts.minute}
        seconds={epochSeconds(now)}
        sweep={!reduced}
        label={label}
        dial={dial}
        clear={clear}
      />
    );
  }

  if (!framed) {
    return (
      <div ref={size.ref} className="flex h-full w-full items-center justify-center">
        {face}
      </div>
    );
  }

  // A rectangle is two squares on its own backdrop: the face fills one (the upper, or the start side in page direction), the
  // information (each month inside its date line, never a row of its own) the other. Percent padding is a share of the width.
  return (
    <div
      ref={size.ref}
      className={`relative grid h-full w-full gap-1 ${wide ? 'grid-cols-2 p-[3%]' : 'grid-rows-2 p-[6%]'}`}
      data-shape={wide ? 'wide' : 'tall'}
    >
      {!clear && <Backdrop face={options.face} dial={dial} wide={wide} />}
      <div className={`relative flex min-h-0 justify-center ${wide ? 'items-center' : 'items-end pb-[4%]'}`}>{face}</div>
      <div className={`relative flex min-h-0 justify-center ${wide ? 'items-center' : 'items-start pt-[4%]'}`}>
        <Info beside={wide}>
          {weekday && (
            <Text size="xl" weight="semibold">
              {weekday}
            </Text>
          )}
          {longDate && (
            <Text size="base" weight="medium" className="whitespace-nowrap">
              {longDate}
            </Text>
          )}
          {hijri && (
            <Text size="sm" tone="muted" className="whitespace-nowrap">
              {hijri}
            </Text>
          )}
          {place && (
            <Text size="sm" tone="muted" weight="medium" className="mt-2 whitespace-nowrap">
              {place}
            </Text>
          )}
        </Info>
      </div>
    </div>
  );
}
