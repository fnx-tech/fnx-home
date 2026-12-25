import { useDeviceCapabilities } from '@fenix/ui';
import { DEFAULT_DENSITY, gridSteps, PX_PER_STEP } from '../settings/gridDensity';

export interface UseColumnReturn {
  /** The px of `cells` squares with the gaps between them. */
  px: (cells: number) => number;
  /** The px between two squares. */
  gap: number;
  /** Squares across the page's column: 12 where they fit, else 6 (a phone), as the home grid steps its 12-wide cards down. */
  cells: 12 | 6;
  /** The column's widest: 12 squares. */
  width: number;
}

/** The home grid's squares at the default density, so every widget on the visitor page keeps the size it has on the home page. */
export function useColumn(): UseColumnReturn {
  const { screenWidth } = useDeviceCapabilities();
  const { gap, cellSize } = gridSteps(DEFAULT_DENSITY, screenWidth || 1440);
  const px = (cells: number) => (cells * cellSize + (cells - 1) * gap) * PX_PER_STEP;
  // 16 px of page margin on each side
  const room = (screenWidth || 1440) - 32;
  const cells = px(12) <= room ? 12 : 6;
  return { px, gap: gap * PX_PER_STEP, cells, width: px(12) };
}
