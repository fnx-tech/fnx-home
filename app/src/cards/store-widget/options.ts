import { inLanguage, type Language } from '../../platform/language/languages';
import type { Names, OutsideAddress, Tier, WidgetSize } from '../../platform/widgets/types';

/** Where the widget came from: the store, a link or a file the visitor gave. Empty while no widget is set. */
export type WidgetOrigin = 'store' | 'link' | 'file' | '';

/** What the card shows of the widget before and beside its frame; copied from `store.json` or from the file's own info line. */
export interface CopyInfo {
  name: Names;
  author: string;
  sizes: WidgetSize[];
  outside: OutsideAddress[];
}

/** What one copy of the card keeps: which widget it runs, its kept version, and what the widget saved. */
export interface StoreWidgetOptions {
  /** The widget's id; empty while no widget is set. */
  id: string;
  from: WidgetOrigin;
  version: string;
  tier: Tier;
  /** A store widget's `<id>/<version>.js` under the store's address, for downloading it again. */
  file: string;
  /** A store widget's fingerprint from `store.json`. */
  sha256: string;
  /** A private widget's file in the device's file area. */
  fileId: string;
  /** What the widget saved with "save my settings". */
  settings: Record<string, unknown>;
  info: CopyInfo | null;
  /** The store's reason when the widget was withdrawn; empty when it was not. */
  withdrawn: string;
  /** True when the withdraw hid a copy that was on the page, so lifting it shows the copy again; a copy the visitor had already hidden stays hidden. */
  hiddenByWithdraw: boolean;
}

export const OPTIONS_VERSION = 1;
export const DEFAULT_OPTIONS: StoreWidgetOptions = {
  id: '',
  from: '',
  version: '',
  tier: 'stable',
  file: '',
  sha256: '',
  fileId: '',
  settings: {},
  info: null,
  withdrawn: '',
  hiddenByWithdraw: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function readNames(value: unknown): Names | undefined {
  return isRecord(value) && typeof value.en === 'string' && typeof value.ar === 'string' ? { en: value.en, ar: value.ar } : undefined;
}

function readInfo(value: unknown): CopyInfo | null {
  if (!isRecord(value)) return null;
  const name = readNames(value.name);
  if (!name) return null;
  return {
    name,
    author: text(value.author),
    sizes: Array.isArray(value.sizes)
      ? value.sizes.flatMap((size) =>
          isRecord(size) && typeof size.w === 'number' && typeof size.h === 'number' ? [{ w: size.w, h: size.h }] : [],
        )
      : [],
    outside: Array.isArray(value.outside)
      ? value.outside.flatMap((entry) => {
          const reason = isRecord(entry) ? readNames(entry.reason) : undefined;
          return isRecord(entry) && reason && typeof entry.address === 'string'
            ? [{ address: entry.address, reason, when: text(entry.when) }]
            : [];
        })
      : [],
  };
}

/** The options as stored, made safe to read: each field that is missing or of the wrong kind takes its default. */
export function readOptions(value: unknown): StoreWidgetOptions {
  if (!isRecord(value)) return DEFAULT_OPTIONS;
  return {
    id: text(value.id),
    from: value.from === 'store' || value.from === 'link' || value.from === 'file' ? value.from : '',
    version: text(value.version),
    tier: value.tier === 'beta' ? 'beta' : 'stable',
    file: text(value.file),
    sha256: text(value.sha256),
    fileId: text(value.fileId),
    settings: isRecord(value.settings) ? value.settings : {},
    info: readInfo(value.info),
    withdrawn: text(value.withdrawn),
    hiddenByWithdraw: value.hiddenByWithdraw === true,
  };
}

/** The frame's one browser flag; nothing may be added to it. */
export const FRAME_SANDBOX = 'allow-scripts';

/** Bounds while the copy has no widget yet, and the starting size. */
const DEFAULT_BOUNDS = { minW: 1, maxW: 4, minH: 1, maxH: 4 };

const isCells = (value: number) => Number.isInteger(value) && value >= 1 && value <= 20;

/** Free size between the smallest and the largest size the widget declared (columns and rows each on their own). */
export function boundsOf(options: StoreWidgetOptions): { minW: number; maxW: number; minH: number; maxH: number } {
  const sizes = options.info?.sizes.filter((size) => isCells(size.w) && isCells(size.h)) ?? [];
  if (sizes.length === 0) return DEFAULT_BOUNDS;
  const widths = sizes.map((size) => size.w);
  const heights = sizes.map((size) => size.h);
  return { minW: Math.min(...widths), maxW: Math.max(...widths), minH: Math.min(...heights), maxH: Math.max(...heights) };
}

/** The widget's own name in the page's language; undefined while none is set, so the card's own name shows. */
export function nameOf(options: StoreWidgetOptions, language: Language): string | undefined {
  const names = options.info?.name;
  if (!names) return undefined;
  const name = inLanguage({ ...names }, language).trim();
  return name === '' ? undefined : name;
}
