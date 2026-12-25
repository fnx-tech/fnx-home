import { type BuiltInSite, STRIP_IDS, STRIPS, type StripId } from './sites';

/** One site of a strip. A built-in site has `nameKey` and a shipped `icon`; an added one has its own `name`. */
export interface FavoriteSite {
  /** Unique inside the strip; the sortable list and React key. */
  id: string;
  address: string;
  /** The words key of a built-in site's name; once the visitor renames the site it is dropped. */
  nameKey?: string;
  /** Empty means "the domain". */
  name: string;
  /** True when the visitor typed the name, so a refresh does not replace it. */
  nameSet?: boolean;
  /** The icon found for the site: a shipped file (`/favicons/...`) or the site's own address. */
  icon?: string;
  /** The icon address the visitor typed; it wins over `icon`. */
  customIcon?: string;
  /** Time of the last refresh; makes the browser load an outside icon again. */
  refreshed?: number;
}

/** The strip's icon size. */
export type IconSize = 'sm' | 'md' | 'lg';
export const ICON_SIZES: readonly IconSize[] = ['sm', 'md', 'lg'];

/** The size option: a fixed size, or 'auto', where the strip picks large buttons on one line or small ones on two by what shows more sites. */
export type IconSizeOption = IconSize | 'auto';
export const ICON_SIZE_OPTIONS: readonly IconSizeOption[] = ['auto', ...ICON_SIZES];

/** How the sites sit on each line; start and end follow the page direction. */
export type Align = 'center' | 'start' | 'end';
export const ALIGNS: readonly Align[] = ['start', 'center', 'end'];

/** A strip that takes its sites from a bookmark folder of the visitor's browser, through the extension. Read-only. */
export interface BookmarkSource {
  kind: 'bookmarks';
  /** The browser's id for the folder. */
  folderId: string;
  /** The folder's name when it was picked, shown until the live name is read. */
  folderName: string;
}

export interface FavoritesOptions {
  /** The strip's name; `nameKey` (a built-in strip) wins over it until the visitor renames it. */
  name: string;
  nameKey?: string;
  showName: boolean;
  /** The site names under their icons; off shows the icons alone (each name stays its tooltip). */
  showSiteNames: boolean;
  iconSize: IconSizeOption;
  align: Align;
  sites: FavoriteSite[];
  /** The ids of the sites in the order the strip draws them; a site it does not name follows, in its stored place. Open on locked strips. */
  order: string[];
  /** Where the sites come from. Missing means the strip's own `sites` (added by hand, or the built-in ones). */
  source?: BookmarkSource;
}

export const OPTIONS_VERSION = 4;

export const DEFAULTS: FavoritesOptions = {
  name: '',
  nameKey: 'card.favorites.name',
  showName: true,
  showSiteNames: true,
  iconSize: 'auto',
  align: 'center',
  sites: [],
  order: [],
};

function builtInSite(site: BuiltInSite): FavoriteSite {
  return { id: site.slug, address: site.url, nameKey: `card.favorites.site.${site.slug}`, name: '', icon: `/favicons/${site.file}` };
}

function builtInOptions(strip: StripId): FavoritesOptions {
  return {
    name: '',
    nameKey: `card.favorites.group.${strip}`,
    showName: true,
    showSiteNames: true,
    iconSize: 'auto',
    align: 'center',
    sites: STRIPS[strip].map(builtInSite),
    order: [],
  };
}

/** The three locked strips, with today's sites and names. Only `showName`, `showSiteNames`, `iconSize`, `align` and `order` stay open on them. */
export const BUILT_IN = STRIP_IDS.map((strip) => ({
  id: `favorites-${strip}`,
  nameKey: `card.favorites.group.${strip}`,
  options: builtInOptions(strip),
  locked: true as const,
}));

export const OPEN_KEYS = ['showName', 'showSiteNames', 'iconSize', 'align', 'order'];

/** The bookmark folder a strip shows; anything that does not name a folder is no source. */
function readSource(value: unknown): BookmarkSource | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const raw = value as Partial<BookmarkSource>;
  return raw.kind === 'bookmarks' && typeof raw.folderId === 'string' && raw.folderId !== ''
    ? { kind: 'bookmarks', folderId: raw.folderId, folderName: typeof raw.folderName === 'string' ? raw.folderName : '' }
    : undefined;
}

/** A site with an id and an address; a name that is not text reads as empty, and any other field that is not of its kind is left out. */
function readSite(value: unknown): FavoriteSite[] {
  if (typeof value !== 'object' || value === null) return [];
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.address !== 'string') return [];
  return [
    {
      id: raw.id,
      address: raw.address,
      name: typeof raw.name === 'string' ? raw.name : '',
      ...(typeof raw.nameKey === 'string' ? { nameKey: raw.nameKey } : {}),
      ...(typeof raw.nameSet === 'boolean' ? { nameSet: raw.nameSet } : {}),
      ...(typeof raw.icon === 'string' ? { icon: raw.icon } : {}),
      ...(typeof raw.customIcon === 'string' ? { customIcon: raw.customIcon } : {}),
      ...(typeof raw.refreshed === 'number' && Number.isFinite(raw.refreshed) ? { refreshed: raw.refreshed } : {}),
    },
  ];
}

/** The options as stored, made safe to read: a missing or broken value gives the defaults. */
export function readOptions(value: unknown): FavoritesOptions {
  if (typeof value !== 'object' || value === null) return DEFAULTS;
  const raw = value as Partial<FavoritesOptions>;
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    nameKey: typeof raw.nameKey === 'string' ? raw.nameKey : undefined,
    showName: raw.showName !== false,
    showSiteNames: raw.showSiteNames !== false,
    iconSize: ICON_SIZE_OPTIONS.includes(raw.iconSize as IconSizeOption) ? (raw.iconSize as IconSizeOption) : 'auto',
    align: ALIGNS.includes(raw.align as Align) ? (raw.align as Align) : 'center',
    sites: Array.isArray(raw.sites) ? raw.sites.flatMap((site) => readSite(site)) : [],
    order: Array.isArray(raw.order) ? raw.order.filter((id): id is string => typeof id === 'string') : [],
    ...(readSource(raw.source) ? { source: readSource(raw.source) } : {}),
  };
}

/** Strips saved before version 2 had no alignment (they keep the centred look); before version 3 the size default was medium, and a saved size stays as the visitor left it, only a missing one becomes 'auto'. Before version 4 there was no `order`; a missing one is the stored order of the sites. */
export function upgradeOptions(old: unknown): FavoritesOptions {
  return readOptions(old);
}

/** The sites in the order the strip draws them: those `order` names first, then the rest in their stored place. Unknown ids are skipped. */
export function orderedSites(options: Pick<FavoritesOptions, 'sites' | 'order'>): FavoriteSite[] {
  const byId = new Map(options.sites.map((site) => [site.id, site]));
  const first = [...new Set(options.order)].flatMap((id) => byId.get(id) ?? []);
  const named = new Set(first.map((site) => site.id));
  return [...first, ...options.sites.filter((site) => !named.has(site.id))];
}

export function stripTitle(options: FavoritesOptions, t: (key: string) => string): string {
  return options.nameKey ? t(options.nameKey) : options.name;
}

/** The name the visitor gave the strip; undefined while it still has a name of ours, which the platform numbers per copy. */
export function ownName(options: Pick<FavoritesOptions, 'name' | 'nameKey'>): string | undefined {
  return options.nameKey ? undefined : options.name || undefined;
}
