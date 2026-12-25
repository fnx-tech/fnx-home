import { describe, expect, it } from 'vitest';
import { assignTiles, type Cell, changeTile, type Fill, fillColour, MAX_TILES, pastel, tileGrid } from './mosaicLayout';
import { MOSAIC_DEFAULTS, RATIO_IDS, ratioParts, SIZE_MAX, SIZE_MIN, upgradeMosaic } from './mosaicValue';

const pictures = (cells: Cell[]) => cells.flatMap((cell) => ('picture' in cell ? [cell.picture] : []));

describe('the tile grid', () => {
  it('covers the viewport with tiles of the chosen shape', () => {
    expect(tileGrid(1000, 600, '1:1', 200)).toMatchObject({ cols: 5, rows: 3, tileWidth: 200, tileHeight: 200, count: 15 });
    expect(tileGrid(1000, 600, '3:4', 200)).toMatchObject({ cols: 7, rows: 3, tileWidth: 150, tileHeight: 200 });
    expect(tileGrid(1000, 600, '16:9', 90)).toMatchObject({ tileWidth: 160, tileHeight: 90, rows: 7 });
  });

  it.each(RATIO_IDS)('handles the %s shape at every size', (ratio) => {
    for (const size of [SIZE_MIN, MOSAIC_DEFAULTS.size, SIZE_MAX]) {
      for (const [width, height] of [
        [1920, 1080],
        [390, 844],
        [320, 240],
      ] as const) {
        const grid = tileGrid(width, height, ratio, size);
        expect(grid.cols).toBeGreaterThanOrEqual(1);
        expect(grid.rows).toBeGreaterThanOrEqual(1);
        expect(grid.count).toBe(grid.cols * grid.rows);
        expect(grid.cols * grid.tileWidth).toBeGreaterThanOrEqual(width);
        expect(grid.rows * grid.tileHeight).toBeGreaterThanOrEqual(height);
        expect(grid.count).toBeLessThanOrEqual(MAX_TILES * 1.2);
        expect(grid.tileWidth / grid.tileHeight).toBeCloseTo(ratioParts(ratio).w / ratioParts(ratio).h);
      }
    }
  });

  it('keeps one tile at the largest size on a tiny screen', () => {
    expect(tileGrid(100, 50, '21:9', SIZE_MAX)).toMatchObject({ cols: 1, rows: 1, count: 1 });
  });

  it('never gives zero or infinite columns for bad numbers', () => {
    for (const [width, height, size] of [
      [0, 0, 0],
      [-5, 10, 100],
      [Number.NaN, 600, 100],
      [1000, 600, 0],
      [1000, 600, -1],
      [1000, 600, Number.NaN],
      [Number.POSITIVE_INFINITY, 600, 100],
    ] as const) {
      const grid = tileGrid(width, height, '16:9', size);
      expect(Number.isFinite(grid.cols) && grid.cols >= 1).toBe(true);
      expect(Number.isFinite(grid.rows) && grid.rows >= 1).toBe(true);
      expect(grid.count).toBeLessThanOrEqual(MAX_TILES * 1.2);
    }
  });

  it('makes tiles larger rather than pass the limit', () => {
    const grid = tileGrid(3840, 2160, '16:9', 80);
    expect(grid.count).toBeLessThanOrEqual(MAX_TILES * 1.2);
    expect(grid.tileHeight).toBeGreaterThan(80);
  });
});

describe('the tiles', () => {
  it('never shows a picture twice', () => {
    for (let run = 0; run < 50; run++) {
      const shown = pictures(assignTiles(12, 20));
      expect(shown).toHaveLength(12);
      expect(new Set(shown).size).toBe(12);
    }
  });

  it('fills the gaps with pastel colours when pictures are fewer than tiles', () => {
    const cells = assignTiles(10, 4);
    expect(pictures(cells).sort()).toEqual([0, 1, 2, 3]);
    expect(cells.filter((cell) => 'colour' in cell)).toHaveLength(6);
  });

  const lightnessOf = (fill: Fill, isDark: boolean) => Number(/^hsl\((\d+) (\d+)% (\d+)%\)$/.exec(fillColour(fill, isDark))?.[3]);

  it('makes light, soft colours in light mode', () => {
    for (let run = 0; run < 200; run++) {
      const fill = pastel();
      expect(lightnessOf(fill, false)).toBeGreaterThanOrEqual(84);
      expect(fillColour(fill, false)).toMatch(/^hsl\(\d+ (3\d|4\d|50)% \d+%\)$/);
    }
  });

  it('makes dark, muted colours in dark mode', () => {
    for (let run = 0; run < 200; run++) {
      const fill = pastel();
      expect(lightnessOf(fill, true)).toBeLessThanOrEqual(32);
      expect(lightnessOf(fill, true)).toBeGreaterThanOrEqual(22);
      expect(fillColour(fill, true)).toMatch(/^hsl\(\d+ (2\d|3\d|40)% \d+%\)$/);
    }
  });

  it('keeps the hue when the mode changes', () => {
    const fill = pastel();
    const hue = (isDark: boolean) => /^hsl\((\d+)/.exec(fillColour(fill, isDark))?.[1];
    expect(hue(true)).toBe(hue(false));
  });

  it('changes one tile to a picture that is not on screen', () => {
    const start = assignTiles(6, 10);
    for (let run = 0; run < 50; run++) {
      const next = changeTile(start, 10);
      const differing = next.filter((cell, at) => cell !== start[at]);
      expect(differing).toHaveLength(1);
      const shown = pictures(next);
      expect(new Set(shown).size).toBe(shown.length);
    }
  });

  it('changes nothing when every picture is already shown', () => {
    const start = assignTiles(6, 4);
    expect(changeTile(start, 4)).toBe(start);
    expect(changeTile([], 4)).toEqual([]);
  });
});

describe('the settings upgrade', () => {
  it('turns the saved width into a height through the saved ratio', () => {
    expect(upgradeMosaic({ ratio: '4:3', size: 160, interval: '5m', grayscale: true })).toMatchObject({
      ratio: '4:3',
      size: 120,
      interval: '5m',
      grayscale: true,
    });
    expect(upgradeMosaic({ ratio: '3:4', size: 160 }).size).toBe(210);
    expect(upgradeMosaic({ ratio: '16:9', size: 320 }).size).toBe(180);
    expect(upgradeMosaic({ ratio: '1:1', size: 80 }).size).toBe(SIZE_MIN);
  });

  it('keeps the folder and stays inside the slider', () => {
    const folder = { id: 'f', name: 'Pictures', count: 3 };
    expect(upgradeMosaic({ folder, ratio: '3:4', size: 320 })).toMatchObject({ folder, size: 430 });
    expect(upgradeMosaic({ ratio: '3:4', size: 9999 }).size).toBe(SIZE_MAX);
  });

  it('falls back to the defaults for what cannot be read', () => {
    expect(upgradeMosaic(undefined)).toEqual(MOSAIC_DEFAULTS);
    expect(upgradeMosaic({ ratio: 'weird', size: 'big' })).toEqual(MOSAIC_DEFAULTS);
  });
});
