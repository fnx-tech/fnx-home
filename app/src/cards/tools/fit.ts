// How many buttons or tiles fit the widget, worked out from sizes measured in its real layout (px). The strip's rules
// are favorites' (src/cards/favorites/capacity.ts), copied because cards do not import cards; the one difference is
// that "All tools" is always drawn, so its place is always kept.

/** Slack (px) for sub-pixel rounding when a measured width is compared with the line. */
const SLACK = 0.5;

/** The sizes of the strip's flow, measured in its real layout. */
export interface StripMeasure {
  /** The flow container's content width and height. */
  width: number;
  height: number;
  /** The height of one button row (without the gap). */
  rowHeight: number;
  /** The gap between items, across and between lines. */
  gap: number;
  /** The "Tools" label that opens the first line; 0 when there is none. */
  heading: number;
  /** Each button's width, in order. */
  items: readonly number[];
  /** The "All tools" button's width. */
  all: number;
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

/** How many buttons to draw so that none is clipped: the most that fit together with "All tools", which stays last. */
export function stripFit(m: StripMeasure): number {
  const lines = linesThatFit(m.height, m.rowHeight, m.gap);
  const head = m.heading > 0 ? [m.heading] : [];
  for (let shown = m.items.length; shown > 0; shown -= 1) {
    if (linesTaken([...head, ...m.items.slice(0, shown), m.all], m.width, m.gap) <= lines) return shown;
  }
  return 0;
}

/** The size of the grid's area and the smallest a tile may be. */
export interface GridMeasure {
  width: number;
  height: number;
  gap: number;
  tileWidth: number;
  tileHeight: number;
}

export interface GridFit {
  /** Columns and rows to draw. */
  columns: number;
  rows: number;
  /** How many of the tiles show; "All tools" takes the place after them. */
  shown: number;
}

/** The tile shape (width over height) the grid leans to when the tiles can be laid out more than one way. */
const TILE_RATIO = 1.6;
/** What one empty place in the last row costs, against a tile shape that is off by a factor of e. */
const EMPTY_PLACE = 2;

/**
 * The grid's layout for `count` tiles plus "All tools": as many columns and rows of at least the smallest tile as the
 * area holds. When they do not all fit, the last place is "All tools" and every place is used. When they do, the
 * columns are the count whose rows fill the whole area with tiles nearest `TILE_RATIO`, an empty place in the last row
 * weighing against it; one row tall, that is every tile side by side.
 */
export function gridFit(m: GridMeasure, count: number): GridFit {
  const across = Math.max(1, Math.floor((m.width + m.gap + SLACK) / (m.tileWidth + m.gap)));
  const down = Math.max(1, Math.floor((m.height + m.gap + SLACK) / (m.tileHeight + m.gap)));
  const shown = Math.min(count, across * down - 1);
  const places = shown + 1;
  if (places >= across * down) return { columns: across, rows: down, shown };
  let best = { columns: Math.min(across, places), score: Number.POSITIVE_INFINITY };
  for (let columns = Math.min(across, places); columns >= 1; columns -= 1) {
    const rows = Math.ceil(places / columns);
    if (rows > down) break;
    const width = (m.width - m.gap * (columns - 1)) / columns;
    const height = (m.height - m.gap * (rows - 1)) / rows;
    const score = Math.abs(Math.log(width / height / TILE_RATIO)) + (EMPTY_PLACE * (rows * columns - places)) / columns;
    if (score < best.score) best = { columns, score };
  }
  return { columns: best.columns, rows: Math.ceil(places / best.columns), shown };
}

/** A strip button's height (the md Button) and the shelf's own vertical padding (`py-1`, both sides), px. */
const STRIP_BUTTON = 36;
const STRIP_PAD = 8;
/** The grid shelf's own padding (`p-3`, both sides), the heading row with the gap under it, and the smallest tile that draws icon, name and count, px. */
const GRID_PAD = 24;
const HEADING_ROW = 36;
const SMALLEST_TILE = 48;
/** A tile of at least this height stacks the icon over the name; a shorter one drops the icon and keeps the name and the count. */
const STACKED_TILE = 96;
/** A tile without the icon this tall holds a two-line name together with the count. */
const TWO_LINES = 68;
/** A tile this tall holds a two-line name (40 px) and nothing else, with 2 px of padding above and below and a 3 px style edge. */
const TWO_LINES_ALONE = 52;

/** What a shelf of `height` px draws so nothing is cut: small buttons in a strip, the heading row and the roomy padding in a grid. `height` 0 (not measured, no layout) is the full layout. */
export interface ShelfLayout {
  /** The shelf is shorter than a normal button with its padding: small buttons, no vertical padding. */
  tight: boolean;
  /** The grid's heading row ("Tools" with its mark) fits above the tiles. */
  heading: boolean;
}

export function shelfLayout(shape: 'strip' | 'grid', height: number, framed: boolean): ShelfLayout {
  if (height <= 0) return { tight: false, heading: true };
  if (shape === 'strip') return { tight: height - (framed ? STRIP_PAD : 0) < STRIP_BUTTON, heading: true };
  const pad = framed ? GRID_PAD : 0;
  if (height - pad - HEADING_ROW >= SMALLEST_TILE) return { tight: false, heading: true };
  if (height - pad >= SMALLEST_TILE) return { tight: false, heading: false };
  return { tight: framed, heading: false };
}

/**
 * How a grid tile of `height` px is drawn: icon over name (`stacked`), or the name alone; `lines` is how many lines the name
 * may take, `detail` whether the count line shows, `dense` whether the tile's padding is trimmed to fit the name. Unmeasured (0) is the
 * stacked tile. A tile too short for two lines and the count gives the count up before it cuts the name.
 */
export interface TileLayout {
  stacked: boolean;
  lines: 1 | 2;
  detail: boolean;
  dense: boolean;
}

export function tileLayout(height: number): TileLayout {
  if (height <= 0 || height >= STACKED_TILE) return { stacked: true, lines: 2, detail: true, dense: false };
  if (height >= TWO_LINES) return { stacked: false, lines: 2, detail: true, dense: false };
  if (height >= TWO_LINES_ALONE) return { stacked: false, lines: 2, detail: false, dense: true };
  return { stacked: false, lines: 1, detail: height >= SMALLEST_TILE, dense: false };
}

/** A stacked tile at least this tall draws a 32 px icon; at least `ROOMY_TILE` by `ROOMY_WIDTH`, a 40 px icon and a larger name. */
const TALL_TILE = 120;
const ROOMY_TILE = 140;
const ROOMY_WIDTH = 200;

/** How large a stacked tile draws its icon and name, by the tile's measured size; unmeasured (0) is the regular tile. */
export type TileScale = 'regular' | 'tall' | 'roomy';

export function tileScale(width: number, height: number): TileScale {
  if (height >= ROOMY_TILE && width >= ROOMY_WIDTH) return 'roomy';
  if (height >= TALL_TILE) return 'tall';
  return 'regular';
}
