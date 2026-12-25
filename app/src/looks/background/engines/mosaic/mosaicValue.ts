import type { FolderInfo } from '../../../../platform/store/folderArea';
import { readFolderChoice } from '../../backgroundChoice';

export const INTERVAL_IDS = ['1m', '5m', '15m', '1h', '1d'] as const;
export type IntervalId = (typeof INTERVAL_IDS)[number];

export const INTERVAL_MS: Record<IntervalId, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '1d': 86_400_000,
};

/** Width to height of a tile. */
export const RATIO_IDS = ['1:1', '3:4', '4:3', '2:3', '3:2', '16:9', '9:16', '21:9'] as const;
export type RatioId = (typeof RATIO_IDS)[number];

/** The tile height, in pixels, the slider offers: from small to very large. */
export const SIZE_MIN = 80;
export const SIZE_MAX = 480;
export const SIZE_STEP = 10;

/** The mosaic's own settings. */
export interface MosaicValue {
  folder: Pick<FolderInfo, 'id' | 'name' | 'count'> | undefined;
  ratio: RatioId;
  /** The height of a tile in pixels (version 1 saved the width). */
  size: number;
  interval: IntervalId;
  grayscale: boolean;
}

export const MOSAIC_DEFAULTS: MosaicValue = { folder: undefined, ratio: '4:3', size: 120, interval: '1m', grayscale: false };

export const isIntervalId = (value: string): value is IntervalId => (INTERVAL_IDS as readonly string[]).includes(value);
export const isRatioId = (value: string): value is RatioId => (RATIO_IDS as readonly string[]).includes(value);

/** Width and height parts of a ratio. */
export function ratioParts(ratio: RatioId): { w: number; h: number } {
  const [w, h] = ratio.split(':').map(Number);
  return { w: w ?? 1, h: h ?? 1 };
}

/** The tile height the slider keeps, whatever was saved. */
export const clampSize = (size: number): number =>
  Number.isFinite(size) ? Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(size / SIZE_STEP) * SIZE_STEP)) : MOSAIC_DEFAULTS.size;

/** Version 1 saved the tile width; version 2 saves the tile height, so the old width is taken through the old ratio. */
export function upgradeMosaic(old: unknown): MosaicValue {
  const saved = typeof old === 'object' && old !== null ? (old as Partial<Record<keyof MosaicValue, unknown>>) : {};
  const ratio = typeof saved.ratio === 'string' && isRatioId(saved.ratio) ? saved.ratio : MOSAIC_DEFAULTS.ratio;
  const { w, h } = ratioParts(ratio);
  const width = typeof saved.size === 'number' ? saved.size : Number.NaN;
  return { ...MOSAIC_DEFAULTS, ...(saved as Partial<MosaicValue>), ratio, size: clampSize((width * h) / w) };
}

/** The saved settings with every field checked; a field that is not valid gets its default. Nothing at all gives undefined. */
export function readMosaic(value: unknown): MosaicValue | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const saved = value as Record<string, unknown>;
  return {
    folder: readFolderChoice(saved.folder),
    ratio: typeof saved.ratio === 'string' && isRatioId(saved.ratio) ? saved.ratio : MOSAIC_DEFAULTS.ratio,
    size: typeof saved.size === 'number' ? clampSize(saved.size) : MOSAIC_DEFAULTS.size,
    interval: typeof saved.interval === 'string' && isIntervalId(saved.interval) ? saved.interval : MOSAIC_DEFAULTS.interval,
    grayscale: typeof saved.grayscale === 'boolean' ? saved.grayscale : MOSAIC_DEFAULTS.grayscale,
  };
}
