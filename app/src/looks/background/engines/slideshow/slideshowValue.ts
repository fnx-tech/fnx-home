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

export const ORDER_IDS = ['sequence', 'random'] as const;
export type OrderId = (typeof ORDER_IDS)[number];

/** The slideshow's own settings. */
export interface SlideshowValue {
  folder: Pick<FolderInfo, 'id' | 'name' | 'count'> | undefined;
  interval: IntervalId;
  order: OrderId;
  /** A slow pan and zoom on the shown picture. */
  pan: boolean;
}

export const SLIDESHOW_DEFAULTS: SlideshowValue = { folder: undefined, interval: '5m', order: 'sequence', pan: false };

export const isIntervalId = (value: string): value is IntervalId => (INTERVAL_IDS as readonly string[]).includes(value);
export const isOrderId = (value: string): value is OrderId => (ORDER_IDS as readonly string[]).includes(value);

/** The saved settings with every field checked; a field that is not valid gets its default. Nothing at all gives undefined. */
export function readSlideshow(value: unknown): SlideshowValue | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const saved = value as Record<string, unknown>;
  return {
    folder: readFolderChoice(saved.folder),
    interval: typeof saved.interval === 'string' && isIntervalId(saved.interval) ? saved.interval : SLIDESHOW_DEFAULTS.interval,
    order: typeof saved.order === 'string' && isOrderId(saved.order) ? saved.order : SLIDESHOW_DEFAULTS.order,
    pan: typeof saved.pan === 'boolean' ? saved.pan : SLIDESHOW_DEFAULTS.pan,
  };
}
