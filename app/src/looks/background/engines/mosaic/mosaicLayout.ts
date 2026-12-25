import { type MosaicValue, ratioParts, SIZE_MIN } from './mosaicValue';

/** More tiles than this would only cost the page; the tiles are made larger to stay under it. */
export const MAX_TILES = 400;

export interface TileGrid {
  cols: number;
  rows: number;
  tileWidth: number;
  tileHeight: number;
  count: number;
}

/** How many tiles of the chosen shape and height cover the viewport. Never fewer than one, whatever the numbers. */
export function tileGrid(viewportWidth: number, viewportHeight: number, ratio: MosaicValue['ratio'], size: number): TileGrid {
  const { w, h } = ratioParts(ratio);
  const positive = (n: number, fallback: number) => (Number.isFinite(n) && n > 0 ? n : fallback);
  const screenWidth = positive(viewportWidth, 1);
  const screenHeight = positive(viewportHeight, 1);
  const cover = (height: number) => {
    const width = (height * w) / h;
    return {
      cols: Math.max(1, Math.ceil(screenWidth / width)),
      rows: Math.max(1, Math.ceil(screenHeight / height)),
      tileWidth: width,
      tileHeight: height,
    };
  };
  let grid = cover(positive(size, SIZE_MIN));
  if (grid.cols * grid.rows > MAX_TILES) grid = cover(grid.tileHeight * Math.sqrt((grid.cols * grid.rows) / MAX_TILES));
  return { ...grid, count: grid.cols * grid.rows };
}

/** A gap-fill colour as its parts, so the same tile keeps its hue when the mode changes: `shade` (0 to 1) places it inside the mode's lightness range. */
export interface Fill {
  hue: number;
  saturation: number;
  shade: number;
}

/** What one tile shows: a picture of the folder (by its place in the list) or a pastel colour. */
export type Cell = { picture: number } | { colour: Fill };

export const cellKey = (cell: Cell): string =>
  'picture' in cell ? `p${cell.picture}` : `c${cell.colour.hue}-${cell.colour.saturation}-${cell.colour.shade}`;

/**
 * The parts of a random pastel. Made as HSL on purpose (a data-driven B1 a2 exemption): the hue is random per tile, so it cannot be a brand
 * role, and a gentle saturation with a light (or, in dark mode, low) lightness is what keeps it pastel next to the pictures.
 */
export function pastel(random: () => number = Math.random): Fill {
  return { hue: Math.floor(random() * 360), saturation: Math.floor(random() * 21), shade: random() };
}

/** Lightness range, in percent, of the fills: light pastels by day, muted dark ones by night. */
export const FILL_LIGHTNESS = { light: { min: 84, max: 92 }, dark: { min: 22, max: 32 } } as const;

/** The CSS colour of a fill in the current mode: the hue stays, the lightness and saturation follow the mode. */
export function fillColour(fill: Fill, isDark: boolean): string {
  const range = isDark ? FILL_LIGHTNESS.dark : FILL_LIGHTNESS.light;
  const saturation = (isDark ? 20 : 30) + fill.saturation;
  const lightness = range.min + Math.floor(fill.shade * (range.max - range.min + 1));
  return `hsl(${fill.hue} ${saturation}% ${Math.min(lightness, range.max)}%)`;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Fills `count` tiles: every picture at most once, in random places; the tiles left over get pastel colours. */
export function assignTiles(count: number, pictureCount: number, random: () => number = Math.random): Cell[] {
  const pictures = shuffle(
    Array.from({ length: pictureCount }, (_, picture) => picture),
    random,
  ).slice(0, count);
  const cells: Cell[] = pictures.map((picture) => ({ picture }));
  while (cells.length < count) cells.push({ colour: pastel(random) });
  return shuffle(cells, random);
}

/** One random tile takes a picture that no tile shows now. Nothing changes when every picture is on screen already. */
export function changeTile(cells: Cell[], pictureCount: number, random: () => number = Math.random): Cell[] {
  if (cells.length === 0) return cells;
  const shown = new Set(cells.flatMap((cell) => ('picture' in cell ? [cell.picture] : [])));
  const free = Array.from({ length: pictureCount }, (_, picture) => picture).filter((picture) => !shown.has(picture));
  const next = free[Math.floor(random() * free.length)];
  if (next === undefined) return cells;
  const out = [...cells];
  out[Math.floor(random() * out.length)] = { picture: next };
  return out;
}
