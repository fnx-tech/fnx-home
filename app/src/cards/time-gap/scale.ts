import type { BadgeSize, TextSize } from '@fenix/ui';

/**
 * The card's type grows with its box in steps. Each step names Fenix sizes and the classes that go with them; the `*Px`
 * numbers are that step's font sizes and room in px, used only to judge whether the step fits the measured box. Every
 * class is written out whole so Tailwind finds it.
 */

/** One step of the vertical list. Step 0 is the list as it is drawn in three squares. */
export interface ListStep {
  /** Unset is the body size, which a name takes when nothing calls for another (Fenix U4). */
  name: TextSize | undefined;
  note: TextSize;
  time: TextSize;
  badge: BadgeSize;
  /** The time in the display face, as a figure; step 0 keeps the body face of the small list. */
  display: boolean;
  /** Width of the gutter, of the meridian column on it, and the rules' start inset, all the same length. */
  gutter: string;
  inset: string;
  icon: string;
  /** Where each half of the meridian stops, clear of the icon. */
  above: string;
  below: string;
  /** Room between the name and the time, end padding of the list, and the row's own vertical padding. */
  gap: string;
  end: string;
  pad: string;
  rowPx: number;
  gutterPx: number;
  endPx: number;
  namePx: number;
  timePx: number;
  badgePx: number;
}

const LIST_STEPS: readonly ListStep[] = [
  {
    name: 'xs',
    note: 'xs',
    time: 'xs',
    badge: 'xs',
    display: false,
    gutter: 'w-9',
    inset: 'ms-9',
    icon: 'size-3.5',
    above: 'bottom-[calc(50%+var(--spacing)*2.5)]',
    below: 'top-[calc(50%+var(--spacing)*2.5)]',
    gap: 'gap-2.5',
    end: 'pe-3',
    pad: '',
    rowPx: 32,
    gutterPx: 36,
    endPx: 12,
    namePx: 12,
    timePx: 12,
    badgePx: 12,
  },
  {
    name: undefined,
    note: 'xs',
    time: 'lg',
    badge: 'xs',
    display: true,
    gutter: 'w-10',
    inset: 'ms-10',
    icon: 'size-4',
    above: 'bottom-[calc(50%+var(--spacing)*2.75)]',
    below: 'top-[calc(50%+var(--spacing)*2.75)]',
    gap: 'gap-2.5',
    end: 'pe-3',
    pad: 'py-1.5',
    rowPx: 62,
    gutterPx: 40,
    endPx: 12,
    namePx: 14,
    timePx: 18,
    badgePx: 12,
  },
  {
    name: 'base',
    note: 'xs',
    time: 'xl',
    badge: 'sm',
    display: true,
    gutter: 'w-11',
    inset: 'ms-11',
    icon: 'size-4',
    above: 'bottom-[calc(50%+var(--spacing)*2.75)]',
    below: 'top-[calc(50%+var(--spacing)*2.75)]',
    gap: 'gap-3',
    end: 'pe-4',
    pad: 'py-2',
    rowPx: 64,
    gutterPx: 44,
    endPx: 16,
    namePx: 16,
    timePx: 20,
    badgePx: 13,
  },
  {
    name: 'lg',
    note: 'sm',
    time: '2xl',
    badge: 'sm',
    display: true,
    gutter: 'w-12',
    inset: 'ms-12',
    icon: 'size-5',
    above: 'bottom-[calc(50%+var(--spacing)*3.5)]',
    below: 'top-[calc(50%+var(--spacing)*3.5)]',
    gap: 'gap-3',
    end: 'pe-5',
    pad: 'py-2.5',
    rowPx: 76,
    gutterPx: 48,
    endPx: 20,
    namePx: 18,
    timePx: 24,
    badgePx: 13,
  },
  {
    name: 'xl',
    note: 'sm',
    time: '3xl',
    badge: 'md',
    display: true,
    gutter: 'w-14',
    inset: 'ms-14',
    icon: 'size-5',
    above: 'bottom-[calc(50%+var(--spacing)*3.5)]',
    below: 'top-[calc(50%+var(--spacing)*3.5)]',
    gap: 'gap-4',
    end: 'pe-6',
    pad: 'py-3',
    rowPx: 92,
    gutterPx: 56,
    endPx: 24,
    namePx: 20,
    timePx: 30,
    badgePx: 14,
  },
  {
    name: '2xl',
    note: 'base',
    time: '4xl',
    badge: 'md',
    display: true,
    gutter: 'w-16',
    inset: 'ms-16',
    icon: 'size-6',
    above: 'bottom-[calc(50%+var(--spacing)*4)]',
    below: 'top-[calc(50%+var(--spacing)*4)]',
    gap: 'gap-5',
    end: 'pe-8',
    pad: 'py-3',
    rowPx: 104,
    gutterPx: 64,
    endPx: 32,
    namePx: 24,
    timePx: 36,
    badgePx: 14,
  },
  {
    name: '2xl',
    note: 'base',
    time: '5xl',
    badge: 'md',
    display: true,
    gutter: 'w-16',
    inset: 'ms-16',
    icon: 'size-6',
    above: 'bottom-[calc(50%+var(--spacing)*4)]',
    below: 'top-[calc(50%+var(--spacing)*4)]',
    gap: 'gap-6',
    end: 'pe-8',
    pad: 'py-3',
    rowPx: 120,
    gutterPx: 64,
    endPx: 32,
    namePx: 24,
    timePx: 48,
    badgePx: 16,
  },
];

export const SMALL_LIST = LIST_STEPS[0] as ListStep;

/** One step of the wide face. Step 0 is one line per city; the others stack the name, the time and the gap. */
export interface WideStep {
  line: boolean;
  /** Unset is the body size (Fenix U4). */
  name: TextSize | undefined;
  note: TextSize;
  time: TextSize;
  badge: BadgeSize;
  icon: string;
  /** Inline padding of a city, and the room between its lines. */
  pad: string;
  gap: string;
  /** Height the city needs, its inline padding, and its font sizes, in px. */
  needPx: number;
  padPx: number;
  namePx: number;
  timePx: number;
  badgePx: number;
}

const WIDE_STEPS: readonly WideStep[] = [
  {
    line: true,
    name: undefined,
    note: 'xs',
    time: 'base',
    badge: 'xs',
    icon: 'size-3.5',
    pad: 'px-3',
    gap: 'gap-2',
    needPx: 24,
    padPx: 12,
    namePx: 14,
    timePx: 16,
    badgePx: 12,
  },
  {
    line: false,
    name: 'xs',
    note: 'xs',
    time: 'xl',
    badge: 'xs',
    icon: 'size-3.5',
    pad: 'px-2.5',
    gap: 'gap-0.5',
    needPx: 68,
    padPx: 10,
    namePx: 12,
    timePx: 20,
    badgePx: 12,
  },
  {
    line: false,
    name: undefined,
    note: 'xs',
    time: '2xl',
    badge: 'xs',
    icon: 'size-4',
    pad: 'px-4',
    gap: 'gap-1',
    needPx: 80,
    padPx: 16,
    namePx: 14,
    timePx: 24,
    badgePx: 12,
  },
  {
    line: false,
    name: undefined,
    note: 'xs',
    time: '3xl',
    badge: 'sm',
    icon: 'size-4',
    pad: 'px-5',
    gap: 'gap-1',
    needPx: 88,
    padPx: 20,
    namePx: 14,
    timePx: 30,
    badgePx: 13,
  },
  {
    line: false,
    name: 'base',
    note: 'sm',
    time: '4xl',
    badge: 'sm',
    icon: 'size-5',
    pad: 'px-6',
    gap: 'gap-1.5',
    needPx: 104,
    padPx: 24,
    namePx: 16,
    timePx: 36,
    badgePx: 13,
  },
  {
    line: false,
    name: 'lg',
    note: 'sm',
    time: '5xl',
    badge: 'md',
    icon: 'size-5',
    pad: 'px-8',
    gap: 'gap-2',
    needPx: 124,
    padPx: 32,
    namePx: 18,
    timePx: 48,
    badgePx: 14,
  },
];

/** What a city shows, as far as its width goes. */
export interface CityText {
  name: string;
  gap: string;
  note: string | null;
}

/** Rough widths, in em, of a letter and of a digit; an estimate too wide only makes the card pick a smaller step. */
const LETTER = 0.55;
const DIGIT = 0.62;
/** "12:20": five characters. */
const TIME_CHARS = 5;

const textPx = (text: string, px: number) => text.length * LETTER * px;
/** A badge: its words, its tone icon and its padding. */
const badgePx = (text: string, px: number) => textPx(text, px) + 1.6 * px + 10;

/** The room a city takes on one wide step, in px. */
function cityWidth(city: CityText, step: WideStep): number {
  const name = textPx(city.name, step.namePx) + step.namePx + 6;
  const time = TIME_CHARS * DIGIT * step.timePx;
  const foot = badgePx(city.gap, step.badgePx) + (city.note ? textPx(city.note, step.badgePx) + 6 : 0);
  const words = step.line ? name + time + foot + 24 : Math.max(name, time, foot);
  return words + 2 * step.padPx + 1;
}

/** How a wide card draws its cities: the step, and when they do not all fit, the width of each city's slot. */
export interface WideLayout {
  step: WideStep;
  /** Px; the slots and the rules between them make up the face's width exactly, so every scroll stop shows whole cities. */
  slot?: number;
  /** How much the whole face is enlarged past the largest step (see `ZOOMS`); 1 is not at all. */
  zoom: number;
}

/**
 * Past the largest step (Fenix `Text` stops at `5xl`) a face with room to spare is drawn larger as a whole, in these steps,
 * so a big card is filled by its cities and not by empty space. A quarter is the least step, so a face only a little larger
 * than the largest step keeps that step's look.
 */
export const ZOOMS = [1.25, 1.5, 1.75, 2, 2.5, 3] as const;

/** The largest zoom step at which content of `needW` by `needH` px fits `roomW` by `roomH`; 1 when none does. */
export function zoomFor(needW: number, needH: number, roomW: number, roomH: number): number {
  return ZOOMS.filter((zoom) => zoom * needW <= roomW && zoom * needH <= roomH).at(-1) ?? 1;
}

/** The share of a wide face the enlarged row of cities may take: nearly all its width, and at most this much of its height, so the band keeps room above and below. */
const WIDE_FILL = { width: 0.9, height: 0.6 } as const;
/** The share of its height the enlarged list may take; its rows carry their own padding and rules, and already span the width. */
const LIST_FILL = 0.9;

/** Cities shown at once on a face that cannot hold them all, where the width allows: one alone reads as a lone city in a wide card. */
const AT_ONCE = 2;

/** Height of a horizontal scrollbar, in px. */
const SCROLLBAR = 16;

/**
 * How a wide card draws its cities, from the px size of its face. The largest step whose cities stand at full height and
 * all fit side by side; when none does, the largest that still shows a few at once, in equal slots, and the row scrolls
 * a slot at a time; `crowded` (the drawn row overflowed though it was reckoned to fit) goes straight to slots. A face too
 * short for a stacked city puts each on one line. Unmeasured (0 by 0) it goes by the box's squares.
 */
export function wideLayout(width: number, height: number, cities: readonly CityText[], rows: number, crowded = false): WideLayout {
  const line = WIDE_STEPS[0] as WideStep;
  const firstStack = WIDE_STEPS[1] as WideStep;
  if (width === 0 || height === 0) return { step: rows === 1 ? line : firstStack, zoom: 1 };
  const across = width - 8;
  const room = height - (rows === 1 ? 8 : 16);
  const steps = room < firstStack.needPx ? [line] : WIDE_STEPS.slice(1).filter((step) => step.needPx <= room);
  const rowWidth = (step: WideStep) => cities.reduce((sum, city) => sum + cityWidth(city, step), 0);
  const together = steps.filter((step) => rowWidth(step) <= across).at(-1);
  if (together && !crowded) {
    const largest = together === WIDE_STEPS.at(-1);
    return {
      step: together,
      zoom: largest ? zoomFor(rowWidth(together), together.needPx, WIDE_FILL.width * across, WIDE_FILL.height * room) : 1,
    };
  }
  // A stacked row that scrolls shows its scrollbar under the cities; on one line it is hidden.
  const scrolling = steps.filter((step) => step.line || step.needPx + SCROLLBAR <= room);
  // Once the estimate has proved short, a slot is reckoned a quarter wider.
  const margin = crowded ? 1.25 : 1;
  const perPage = (step: WideStep) =>
    Math.max(1, Math.floor((across + 1) / (margin * Math.max(...cities.map((city) => cityWidth(city, step))))));
  const want = Math.min(cities.length, AT_ONCE);
  const step = scrolling.filter((each) => perPage(each) >= want).at(-1) ?? scrolling[0] ?? (steps[0] as WideStep);
  const count = perPage(step);
  return { step, slot: (across - (count - 1)) / count, zoom: 1 };
}

/**
 * Whether the small list is too narrow to keep its meridian column: a name, or its "tomorrow" or "yesterday" note, would
 * be cut or left out beside the gutter. The column then steps aside as it does in a box under 10 rem wide.
 */
export function smallListNarrow(width: number, cities: readonly CityText[]): boolean {
  if (width === 0) return false;
  const step = SMALL_LIST;
  return cities.some((city) => {
    const words = Math.max(textPx(city.name, step.namePx), city.note ? textPx(city.note, step.namePx) : 0);
    const end = Math.max(TIME_CHARS * DIGIT * step.timePx, badgePx(city.gap, step.badgePx));
    // the gutter, a gap, the words, a gap, the time over the badge, the end padding
    return step.gutterPx + 10 + words + 10 + end + step.endPx > width;
  });
}

/** The room the list's rows need at a step, in px: the widest row and all rows with their rules. */
function listNeed(cities: readonly CityText[], step: ListStep): { width: number; height: number } {
  const width = Math.max(
    ...cities.map((city) => {
      const name = textPx(city.name, step.namePx);
      const end = Math.max(TIME_CHARS * DIGIT * step.timePx, badgePx(city.gap, step.badgePx));
      return step.gutterPx + name + 12 + end + step.endPx;
    }),
  );
  return { width, height: cities.length * (step.rowPx + 1) };
}

/** The list's room in px: its face less the vertical padding. */
const listRoom = (height: number) => height - 16;

/**
 * The step the vertical list draws in: the largest whose rows all fit the face's height and whose longest row fits its
 * width; `crowded` (a name came out cut though it was reckoned to fit) takes the step below. A box of three squares wide
 * and up to four high always keeps step 0, the small list.
 */
export function listStep(
  width: number,
  height: number,
  cities: readonly CityText[],
  box: { w: number; h: number },
  crowded = false,
): ListStep {
  if ((box.w <= 3 && box.h <= 4) || width === 0 || height === 0) return SMALL_LIST;
  const room = listRoom(height);
  let best = 0;
  LIST_STEPS.forEach((step, index) => {
    if (index === 0) return;
    const need = listNeed(cities, step);
    if (need.height <= room && need.width <= width) best = index;
  });
  return LIST_STEPS[crowded ? Math.max(0, best - 1) : best] as ListStep;
}

/** How much the list is enlarged as a whole (see `ZOOMS`): only at the largest step, and never once a name came out cut. */
export function listZoom(width: number, height: number, cities: readonly CityText[], step: ListStep, crowded = false): number {
  if (crowded || step !== LIST_STEPS.at(-1) || width === 0 || height === 0) return 1;
  const need = listNeed(cities, step);
  return zoomFor(need.width, need.height, width, LIST_FILL * listRoom(height));
}
