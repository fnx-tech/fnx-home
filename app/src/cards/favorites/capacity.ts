/** The estimate used before the strip is measured (first paint, tests without layout): 64 px cells and the card's padding. */
const CELL = 64;
const PAD = 32;
const NAME_ROW = 24;

import type { IconSize } from './options';

/** An icon button's side for each icon size (the h-7 / h-9 / h-11 buttons of SiteButton); a labelled site adds its name beside it. */
const ICON: Record<IconSize, number> = { sm: 28, md: 36, lg: 44 };
// a name beside its icon in Fenix xs text: most site names take about this much with the button's own padding
const NAME = 64;
const GAP = 4;

/** The old height rule for names (kept for the estimate's default; the strip's own option decides). */
export const LABELLED_FROM_ROWS = 3;

export function isLabelled(h: number): boolean {
  return h >= LABELLED_FROM_ROWS;
}

/** The pixel size of the area the icons flow in. */
export interface StripSize {
  width: number;
  height: number;
}

/**
 * How many items (icons, or the "All n" button) fit in `size`. In a one-row strip the name sits in the flow and
 * takes two places.
 */
export function capacityIn(size: StripSize, labelled: boolean, inlineName: boolean, iconSize: IconSize = 'sm'): number {
  const side = ICON[iconSize];
  const perRow = Math.max(1, Math.floor((size.width + GAP) / ((labelled ? side + NAME : side) + GAP)));
  const rows = Math.max(1, Math.floor((size.height + GAP) / (side + GAP)));
  const total = perRow * rows;
  return inlineName ? Math.max(1, total - 2) : total;
}

/** The icon area of a strip `w` by `h` cells, estimated at 64 px a cell. */
function estimate(w: number, h: number, showName: boolean): StripSize {
  const nameRow = showName && h >= 2 ? NAME_ROW : 0;
  return { width: w * CELL - PAD, height: h * CELL - PAD - nameRow };
}

/** How many items one strip holds at `w` by `h` cells, by the 64 px estimate. */
export function capacity(w: number, h: number, showName: boolean, labelled = isLabelled(h), iconSize: IconSize = 'sm'): number {
  return capacityIn(estimate(w, h, showName), labelled, showName && h < 2, iconSize);
}

/** How many of `count` sites are drawn; when some do not fit, one place is kept for the "All n" button. */
export function sitesThatFit(count: number, places: number): number {
  return count <= places ? count : Math.max(0, places - 1);
}

/** The same, from the estimate. */
export function visibleSites(
  count: number,
  w: number,
  h: number,
  showName: boolean,
  labelled = isLabelled(h),
  iconSize: IconSize = 'sm',
): number {
  return sitesThatFit(count, capacity(w, h, showName, labelled, iconSize));
}

/** Slack (px) for sub-pixel rounding when a measured width is compared with the line. */
const SLACK = 0.5;

/** The sizes of a strip's flow, measured in its real layout (px). */
export interface FlowMeasure {
  /** The flow container's content width and height. */
  width: number;
  height: number;
  /** The height of one site row at the chosen icon size and name setting (without the gap). */
  rowHeight: number;
  /** The gap between items, across and between lines. */
  gap: number;
  /** The inline strip name that opens the first line; 0 when the name is not inline. */
  heading: number;
  /** Each site's width, with its name when names show. */
  sites: readonly number[];
  /** The "+N" button's width. */
  button: number;
  /** Most lines to use even when the height holds more (the Auto size's one line of large buttons, two of small ones). */
  maxLines?: number;
}

/** How many lines `height` holds: `floor(height / line height)`, where the line height is a row plus its gap. */
export function linesThatFit(height: number, rowHeight: number, gap: number): number {
  if (rowHeight <= 0) return 1;
  return Math.max(1, Math.floor((height + gap + SLACK) / (rowHeight + gap)));
}

/** The lines `widths` take when they flow in order into `width`, as flex-wrap lays them out. */
export function linesTaken(widths: readonly number[], width: number, gap: number): number {
  let lines = 1;
  let used = 0;
  for (const item of widths) {
    if (used > 0 && used + gap + item > width + SLACK) {
      lines += 1;
      used = item;
    } else {
      used = used > 0 ? used + gap + item : item;
    }
  }
  return lines;
}

/**
 * How many sites to draw so that none is clipped: all when they fit in the lines the height holds; otherwise the most
 * that fit together with the "+N" button, which stays last on the last line.
 */
export function measuredSites(m: FlowMeasure): number {
  const lines = Math.min(linesThatFit(m.height, m.rowHeight, m.gap), m.maxLines ?? Number.POSITIVE_INFINITY);
  const head = m.heading > 0 ? [m.heading] : [];
  if (linesTaken([...head, ...m.sites], m.width, m.gap) <= lines) return m.sites.length;
  for (let shown = m.sites.length - 1; shown > 0; shown -= 1) {
    if (linesTaken([...head, ...m.sites.slice(0, shown), m.button], m.width, m.gap) <= lines) return shown;
  }
  return 0;
}

/** What the Auto size decided: the button size to draw, whether the names are dropped, and how many sites show. */
export interface AutoFit {
  size: 'lg' | 'sm';
  shown: number;
  /** Small icon-only buttons: the names are hidden because the labelled buttons show fewer sites. Left out otherwise. */
  bare?: true;
}

/**
 * The Auto icon size. `large` is the flow measured with large buttons, `small` the same flow with small ones, `bare` the
 * same with small icon-only buttons (left out when the names are already off). Large buttons get one line; small buttons
 * get two, but labelled ones only when two lines fit the height. Whichever shows the most sites (counted as
 * `measuredSites` does, so nothing overflows) wins; on a tie large wins over small, and small over icon-only.
 */
export function autoFit(large: FlowMeasure, small: FlowMeasure, bare?: FlowMeasure): AutoFit {
  const big = measuredSites({ ...large, maxLines: 1 });
  let best: AutoFit = { size: 'lg', shown: big };
  if (linesThatFit(small.height, small.rowHeight, small.gap) >= 2) {
    const little = measuredSites({ ...small, maxLines: 2 });
    if (little > best.shown) best = { size: 'sm', shown: little };
  }
  if (bare) {
    const icons = measuredSites({ ...bare, maxLines: 2 });
    if (icons > best.shown) best = { size: 'sm', shown: icons, bare: true };
  }
  return best;
}

/** The smallest site tile (px): a 40 px icon tile over a name of up to two lines, with its padding. */
const TILE_WIDTH = 104;
const TILE_HEIGHT = 88;
/** The tiles' gap (`gap-2`), the frame's side padding (`px-4`) and its padding above and below the tiles (`py-3`). */
const TILE_GAP = 8;
const FRAME_SIDES = 32;
const FRAME_ENDS = 24;
/** The strip's name on its own line over the tiles: one 20 px line and the gap under it. */
const TITLE_ROW = 28;
/** The tile shape (width over height) the grid leans to, and what one empty place in the last row costs against it. */
const TILE_RATIO = 1.2;
const EMPTY_PLACE = 1;
/** A tile at least this wide and tall draws the 56 px icon tile and the larger name. */
const ROOMY_WIDTH = 160;
const ROOMY_HEIGHT = 140;

/** The sites as a grid of tiles: columns, rows, and how large each tile draws its icon and name. */
export interface TileGrid {
  columns: number;
  rows: number;
  scale: 'regular' | 'roomy';
}

/**
 * The tile grid an Auto strip of `width` by `height` px (its frame) draws instead of a line of buttons, or null. Tiles
 * are drawn only when at least two rows of the smallest tile fit and every site has a tile, so the strip never shows
 * fewer sites as tiles than as buttons. The columns, at most `maxColumns`, are the count whose rows fill the area with
 * tiles nearest `TILE_RATIO`, an empty place in the last row weighing against it. Unmeasured (0) is null.
 */
export function tileGrid(
  width: number,
  height: number,
  titled: boolean,
  count: number,
  maxColumns = Number.POSITIVE_INFINITY,
): TileGrid | null {
  const areaWidth = width - FRAME_SIDES;
  const areaHeight = height - FRAME_ENDS - (titled ? TITLE_ROW : 0);
  if (count === 0 || areaWidth <= 0 || areaHeight <= 0) return null;
  const across = Math.min(maxColumns, Math.floor((areaWidth + TILE_GAP + SLACK) / (TILE_WIDTH + TILE_GAP)));
  const down = Math.floor((areaHeight + TILE_GAP + SLACK) / (TILE_HEIGHT + TILE_GAP));
  if (down < 2 || across < 1 || across * down < count) return null;
  let best: { columns: number; rows: number; score: number; tile: { width: number; height: number } } | null = null;
  for (let columns = Math.min(across, count); columns >= 1; columns -= 1) {
    const rows = Math.ceil(count / columns);
    if (rows > down) break;
    const tile = {
      width: (areaWidth - TILE_GAP * (columns - 1)) / columns,
      height: (areaHeight - TILE_GAP * (rows - 1)) / rows,
    };
    const score = Math.abs(Math.log(tile.width / tile.height / TILE_RATIO)) + (EMPTY_PLACE * (rows * columns - count)) / columns;
    if (!best || score < best.score) best = { columns, rows, score, tile };
  }
  if (!best) return null;
  const roomy = best.tile.width >= ROOMY_WIDTH && best.tile.height >= ROOMY_HEIGHT;
  return { columns: best.columns, rows: best.rows, scale: roomy ? 'roomy' : 'regular' };
}
