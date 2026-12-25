import { cn, Empty, EmptyDescription, EmptyHeader, EmptyTitle, ScrollArea, Separator } from '@fenix/ui';
import { Fragment, type ReactNode } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import { directionOf } from '../../platform/language/languages';
import { deviceTimeZone } from '../../platform/places/places';
import { useNow } from '../../platform/time/useNow';
import { gapText } from './GapBadge';
import { gapBetween } from './gap';
import { cityName, pickedCities, type TimeGapOptions } from './options';
import { type CityText, type ListStep, listStep, listZoom, SMALL_LIST, smallListNarrow, wideLayout } from './scale';
import { TimeGapCell } from './TimeGapCell';
import { TimeGapRow } from './TimeGapRow';
import { useCrowded } from './useCrowded';

/** Few rows sit in the middle of the card's height; more rows than fit scroll from the first one. At 3x1 the box is exactly one row, so scrolling lands on whole rows (each row carries snap-start). */
const LIST = 'h-full w-full flex flex-col justify-center-safe snap-y snap-mandatory';

/** A wide card (wider than 3 squares and than tall) sets its cities side by side and scrolls sideways; it has no meridian or gutter. */
const WIDE_LIST = 'h-full w-full flex snap-x snap-mandatory';

/** The cities sit together in the middle of the face; when they overflow it, the auto margins fall to 0 and the row scrolls from its first city. */
const WIDE_ROW = 'm-auto flex shrink-0 items-stretch';

/** The meridian column and gutter step aside in a box under 10 rem wide (the container is the face), so the name and the time keep the room. */
const NARROW_ONLY = '[@container(max-width:9.9rem)]:hidden';

/** The same column put aside whatever the width, where the words would not fit beside it (`smallListNarrow`). */
const ASIDE = 'hidden';

/** On one line (the list at 3x1, a wide face too short to stack) the scrollbar would sit on the text. */
const HIDDEN_BAR = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

const isWide = (box: CardBox) => box.w > 3 && box.w > box.h;

/** The wide row ran past the face it scrolls in. */
const rowOverflows = (row: HTMLElement) => row.offsetWidth > (row.parentElement?.clientWidth ?? row.offsetWidth) + 1;

/** A name in the list ended in an ellipsis. */
const nameCut = (list: HTMLElement) =>
  [...list.querySelectorAll('[data-slot="time-gap-row"] > div > :first-child')].some((name) => name.scrollWidth > name.clientWidth + 1);

/**
 * The card's own face: a tall tile with the cards group's largest corner, washed from a day sky at the top to a night sky
 * at the bottom, the way the list runs from cities in daylight to cities in the dark. Under Solid the platform draws a Card
 * instead and this face steps aside; under Transparent only its outline stays; under Colour the picked colour (the
 * visitor's own, B1 a2, FT-C7 b) replaces the fill and the wash.
 */
function Face({
  box,
  step = SMALL_LIST,
  zoom = 1,
  narrow = false,
  measure,
  children,
}: {
  box: CardBox;
  step?: ListStep;
  /** The face's content and gutter drawn larger as a whole (`ZOOMS` in `scale.ts`); 1 draws them as they are. */
  zoom?: number;
  /** The meridian column and its gutter step aside (`smallListNarrow`). */
  narrow?: boolean;
  measure?: (node: HTMLElement | null) => void;
  children: ReactNode;
}) {
  const wide = isWide(box);
  // Zoom, not a transform: the rows are laid out at the larger size, so they still fill the face's width and height.
  const zoomed = zoom > 1 ? { zoom } : undefined;
  if (box.surface === 'solid')
    return (
      <div ref={measure} className="h-full w-full [container-type:size]">
        {children}
      </div>
    );
  const fill = box.surface === 'transparent' ? 'none' : box.surface === 'color' ? 'colour' : 'own';
  return (
    <div ref={measure} className="relative isolate h-full w-full [container-type:size]">
      <div
        aria-hidden="true"
        data-part="surface"
        data-surface-fill={fill}
        style={fill === 'colour' ? { backgroundColor: box.surfaceColor } : undefined}
        className={cn(
          'pointer-events-none absolute inset-0 z-[-1] overflow-hidden rounded-cards-2xl border border-cards-line',
          fill === 'own' && 'bg-cards-surface shadow-surface',
          fill === 'colour' && 'shadow-surface',
        )}
      >
        {fill === 'own' && (
          <>
            <div
              data-part="wash"
              className="absolute inset-0 bg-linear-to-b from-palette-sky-soft/45 to-palette-indigo-soft/45 dark:from-palette-sky-soft/15 dark:to-palette-indigo-soft/20"
            />
            {/* The gutter under the meridian, as wide as the padding and the icon column. */}
            {!wide && (
              <div
                data-part="gutter"
                style={zoomed}
                className={cn(
                  'absolute inset-y-0 start-0 border-e border-cards-line bg-surface-inset',
                  step.gutter,
                  narrow ? ASIDE : NARROW_ONLY,
                )}
              />
            )}
          </>
        )}
      </div>
      <div
        data-zoom={zoomed ? zoom : undefined}
        style={zoomed}
        className={cn(
          'h-full w-full',
          wide ? 'px-1' : cn(narrow ? 'ps-3' : 'ps-0 [@container(max-width:9.9rem)]:ps-3', step.end),
          box.h === 1 ? 'py-1' : 'py-2',
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * The picked cities on the card's own face: a vertical list, a row per city, that scrolls inside the card when the cities
 * do not all fit; or, on a wide card, the cities side by side. Both grow their type with the face (`scale.ts`).
 */
export function TimeGapCard({ box }: { box: CardBox & { options?: TimeGapOptions } }) {
  const wide = isWide(box);
  const now = useNow(false, box.preview);
  const zone = deviceTimeZone();
  const cities = pickedCities(box.options);
  const size = useBoxSize();
  const fitKey = `${size.width}x${size.height}:${cities.map((city) => cityName(city, box.language)).join('|')}`;
  const wideCrowd = useCrowded(fitKey, wide, rowOverflows);
  const listCrowd = useCrowded(fitKey, !wide, nameCut);

  if (cities.length === 0) {
    return (
      <Face box={box}>
        <Empty className="h-full">
          <EmptyHeader>
            <EmptyTitle>{box.t('card.time-gap.empty')}</EmptyTitle>
            <EmptyDescription>{box.t('card.time-gap.empty-hint')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Face>
    );
  }

  const shown = cities.map((city) => ({
    city,
    name: cityName(city, box.language),
    gap: gapBetween(now, city.timeZone, zone),
  }));
  const texts: CityText[] = shown.map(({ name, gap }) => ({
    name,
    gap: gapText(gap.minutes, box.t),
    note: gap.day === 0 ? null : box.t(gap.day > 0 ? 'card.time-gap.tomorrow' : 'card.time-gap.yesterday'),
  }));

  if (wide) {
    const { step, slot, zoom } = wideLayout(size.width, size.height, texts, box.h, wideCrowd.crowded);
    return (
      <Face box={box} zoom={zoom} measure={size.ref}>
        <ScrollArea orientation="horizontal" dir={directionOf(box.language)} className={cn(WIDE_LIST, step.line && HIDDEN_BAR)}>
          <div ref={slot ? undefined : wideCrowd.ref} className={WIDE_ROW}>
            {shown.map(({ city, name, gap }, index) => (
              <Fragment key={city.id}>
                {index > 0 && <Separator orientation="vertical" className="h-auto self-stretch" />}
                <TimeGapCell name={name} timeZone={city.timeZone} gap={gap} now={now} t={box.t} step={step} slot={slot} />
              </Fragment>
            ))}
          </div>
        </ScrollArea>
      </Face>
    );
  }

  const step = listStep(size.width, size.height, texts, box, listCrowd.crowded);
  const zoom = listZoom(size.width, size.height, texts, step, listCrowd.crowded);
  const narrow = step === SMALL_LIST && smallListNarrow(size.width, texts);
  return (
    <Face box={box} step={step} zoom={zoom} narrow={narrow} measure={size.ref}>
      <ScrollArea
        ref={step === SMALL_LIST ? undefined : listCrowd.ref}
        dir={directionOf(box.language)}
        className={cn(LIST, box.h === 1 && HIDDEN_BAR)}
      >
        {shown.map(({ city, name, gap }, index) => (
          <Fragment key={city.id}>
            {/* The rule starts after the meridian, so the line through the icons runs on unbroken. */}
            {index > 0 && <Separator className={cn(narrow ? 'ms-0' : step.inset, 'w-auto [@container(max-width:9.9rem)]:ms-0')} />}
            <TimeGapRow
              name={name}
              timeZone={city.timeZone}
              gap={gap}
              now={now}
              t={box.t}
              first={index === 0}
              last={index === cities.length - 1}
              fill={box.h === 1}
              step={step}
              narrow={narrow}
            />
          </Fragment>
        ))}
      </ScrollArea>
    </Face>
  );
}
