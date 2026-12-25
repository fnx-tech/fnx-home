/** What the widget shows: the tool categories, or the visitor's own chosen tools. */
export type ToolsShow = 'categories' | 'favorites';
export const SHOW_OPTIONS: readonly ToolsShow[] = ['categories', 'favorites'];

export interface ToolsOptions {
  show: ToolsShow;
  /** The chosen tools' ids, in the visitor's order. Ids of tools that are gone stay stored and are skipped when drawn. */
  favorites: string[];
  /** True once the visitor has changed the list: an empty list then stays empty instead of starting from the stars. */
  chosen?: true;
}

export const OPTIONS_VERSION = 1;

export const DEFAULTS: ToolsOptions = { show: 'categories', favorites: [] };

/** The options as stored, made safe to read: a missing or broken value gives the defaults; each id is kept once. */
export function readOptions(value: unknown): ToolsOptions {
  if (typeof value !== 'object' || value === null) return DEFAULTS;
  const raw = value as Partial<ToolsOptions>;
  return {
    ...(raw.chosen === true ? { chosen: true as const } : {}),
    show: SHOW_OPTIONS.includes(raw.show as ToolsShow) ? (raw.show as ToolsShow) : 'categories',
    favorites: Array.isArray(raw.favorites) ? [...new Set(raw.favorites.filter((id): id is string => typeof id === 'string'))] : [],
  };
}

/** Before version 1 the widget had no options: anything older reads as the defaults. */
export function upgradeOptions(old: unknown): ToolsOptions {
  return readOptions(old);
}

/** The widget's shape by its height: a strip of buttons one row tall, a grid of tiles from two rows. */
export type ToolsShape = 'strip' | 'grid';
export function shapeOf(h: number): ToolsShape {
  return h >= 2 ? 'grid' : 'strip';
}

/**
 * A widget whose visitor never changed the list starts from the visitor's starred tools (`tools.favorites`), in their
 * order. The first change stores that list as the widget's own, and the stars no longer reach it.
 */
export function startFromStars(options: ToolsOptions, starred: readonly string[]): ToolsOptions {
  return options.chosen || options.favorites.length > 0 || starred.length === 0 ? options : { ...options, favorites: [...starred] };
}

/** Ticks or unticks one tool: a ticked tool joins the end of the order, an unticked one leaves it. */
export function toggleFavorite(options: ToolsOptions, id: string, on: boolean): ToolsOptions {
  const without = options.favorites.filter((other) => other !== id);
  return { ...options, chosen: true, favorites: on ? [...without, id] : without };
}

/**
 * The order after a drag. `ids` holds only the tools that are drawn; stored ids of tools that are gone keep their
 * place at the end, so a tool that comes back is not lost.
 */
export function reorderFavorites(options: ToolsOptions, ids: readonly string[]): ToolsOptions {
  const moved = new Set(ids);
  return { ...options, chosen: true, favorites: [...ids, ...options.favorites.filter((id) => !moved.has(id))] };
}
