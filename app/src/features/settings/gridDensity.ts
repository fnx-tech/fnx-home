/** The two numbers of the page's grid, in px at 100% density: the space between squares and the side of a square. */
export interface GridDensity {
  gap: number;
  size: number;
}

/** Where the setting is kept in the device store, and the version of its shape. */
export const DENSITY_KEY = 'grid.density';
export const DENSITY_VERSION = 1;

/** The space between squares is nearly none; whoever wants room leaves a square empty. */
export const GAP_RANGE = { min: 0, max: 24, step: 1 } as const;
/** 64 px is 16 spacing steps. */
export const SIZE_RANGE = { min: 40, max: 80, step: 4 } as const;
export const DEFAULT_DENSITY: GridDensity = { gap: 4, size: 64 };

/** Fenix's spacing step is 4 px at 100% density; the grid takes both numbers in steps. */
export const PX_PER_STEP = 4;

const inRange = (value: unknown, { min, max }: { min: number; max: number }): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export function isGridDensity(value: unknown): value is GridDensity {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return inRange(v.gap, GAP_RANGE) && inRange(v.size, SIZE_RANGE);
}

/** The grid's `gap` and `cellSize` (spacing steps) for a density, with the square shrunk on a narrow screen so a phone keeps 6 columns. */
export function gridSteps(density: GridDensity, screenWidth: number): { gap: number; cellSize: number } {
  const gap = density.gap / PX_PER_STEP;
  // 6 squares and 7 gaps across, with a gap to spare; never under 8 steps (32 px)
  const room = Math.floor((screenWidth / PX_PER_STEP - 8 * gap) / 6);
  return { gap, cellSize: Math.min(density.size / PX_PER_STEP, Math.max(8, room)) };
}
