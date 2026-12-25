import { formatTime, Text } from '@fenix/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { DayNight } from './DayNight';
import { GapBadge } from './GapBadge';
import { type Gap, isDay } from './gap';
import { type ListStep, SMALL_LIST } from './scale';

/**
 * Whether the "tomorrow" or "yesterday" note fits whole under the name in the column it is `ref`'d on. The note's width is
 * kept from when it was last drawn, so a column that grows again brings it back; where there is no layout it fits.
 */
function useNoteFits(): { ref: (node: HTMLElement | null) => void; fits: boolean } {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [fits, setFits] = useState(true);
  const natural = useRef(0);
  useLayoutEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      const width = node.querySelector('[data-part="note"]')?.scrollWidth ?? 0;
      if (width > 0) natural.current = width;
      setFits(node.clientWidth === 0 || node.clientWidth >= natural.current);
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { ref: setNode, fits };
}

/** The small list's row height in pixels; N rows with their separators fit N squares of 64 px, so the list scrolls only when rows truly overflow. */
export const ROW_PX = SMALL_LIST.rowPx;

interface Props {
  name: string;
  timeZone: string;
  gap: Gap;
  now: Date;
  t: (key: string) => string;
  /** The first row's meridian starts at its icon, the last row's ends there. */
  first: boolean;
  last: boolean;
  /** The row is as tall as the list's box, so a one-row box shows one whole row and never the edge of the next. */
  fill?: boolean;
  /** The sizes the list is drawn in; a box larger than its rows draws them larger. */
  step?: ListStep;
  /** The meridian column steps aside whatever the width (`smallListNarrow`). */
  narrow?: boolean;
}

/** One half of the meridian, the line through the day/night icons; it stops short of the icon and covers the rule above the row. */
const MERIDIAN = 'pointer-events-none absolute inset-x-0 mx-auto w-px bg-border';

/**
 * One city as a row: day/night icon on the meridian, name (wraps at spaces only, never inside a word; with "tomorrow" or "yesterday" under it when that fits whole),
 * then the time over the gap at the end, so the name keeps room in the card's three squares.
 */
export function TimeGapRow({ name, timeZone, gap, now, t, first, last, fill = false, step = SMALL_LIST, narrow = false }: Props) {
  const noteFit = useNoteFits();
  const note = gap.day !== 0 ? t(gap.day > 0 ? 'card.time-gap.tomorrow' : 'card.time-gap.yesterday') : null;
  return (
    <div
      data-slot="time-gap-row"
      className={`flex snap-start items-center ${step.gap} min-w-0${step.pad ? ` ${step.pad}` : ''}${fill ? ' h-full shrink-0' : ''}`}
      style={{ minHeight: step.rowPx }}
    >
      <span
        className={`relative flex ${step.gutter} shrink-0 items-center justify-center self-stretch ${narrow ? 'hidden' : '[@container(max-width:9.9rem)]:hidden'}`}
        data-part="meridian"
      >
        {!first && <span aria-hidden="true" className={`${MERIDIAN} -top-px ${step.above}`} />}
        <DayNight day={isDay(now, timeZone)} t={t} size={step.icon} />
        {!last && <span aria-hidden="true" className={`${MERIDIAN} ${step.below} bottom-0`} />}
      </span>
      <div ref={noteFit.ref} className="flex min-w-0 flex-1 flex-col">
        <Text size={step.name} weight="medium" className="overflow-hidden text-ellipsis break-normal">
          {name}
        </Text>
        {note && noteFit.fits && (
          <Text size={step.note} tone="muted" className="truncate" data-part="note">
            {note}
          </Text>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <Text
          size={step.time}
          fluid={step.display ? false : undefined}
          font={step.display ? 'display' : undefined}
          weight="bold"
          numeric
          dir="ltr"
        >
          {formatTime(now, timeZone)}
        </Text>
        <GapBadge
          minutes={gap.minutes}
          t={t}
          size={step.badge}
          className="justify-center whitespace-nowrap [@container(max-height:3.4rem)]:hidden"
        />
      </div>
    </div>
  );
}
