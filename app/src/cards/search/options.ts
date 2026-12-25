import { PROVIDERS, providerById, type SearchProvider } from './providers';

/** What the visitor sets on the search card: which engines the picker offers (platform contract section 1). */
export interface SearchOptions {
  /** Engine ids, in the order of `PROVIDERS`; never empty. */
  shown: string[];
}

export const OPTIONS_VERSION = 1;

export const DEFAULT_SHOWN: readonly string[] = ['google', 'bing', 'duckduckgo', 'brave', 'perplexity', 'chatgpt', 'youtube', 'wikipedia'];

export const DEFAULT_OPTIONS: SearchOptions = { shown: [...DEFAULT_SHOWN] };

/** Whatever the platform hands over, made into a full set of options: unknown ids dropped, catalog order, never empty. */
export function readOptions(value: unknown): SearchOptions {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>).shown : undefined;
  const ids = Array.isArray(raw) ? raw : [];
  const shown = PROVIDERS.filter((p) => ids.includes(p.id)).map((p) => p.id);
  return { shown: shown.length > 0 ? shown : [...DEFAULT_SHOWN] };
}

/** Version 1 is the only shape so far; older or damaged values are read the same way. */
export function upgradeOptions(old: unknown, _fromVersion: number): SearchOptions {
  return readOptions(old);
}

/** The engines the picker offers, in catalog order. */
export function shownProviders(options: SearchOptions): SearchProvider[] {
  return PROVIDERS.filter((p) => options.shown.includes(p.id));
}

/** The engine in use: the saved one when it is offered, else the first offered. */
export function activeProvider(options: SearchOptions, savedId: string | undefined): SearchProvider {
  const offered = shownProviders(options);
  return offered.find((p) => p.id === savedId) ?? offered[0] ?? providerById(savedId);
}

/** An engine can't be unticked while it is the active one or the last one ticked. */
export function canUntick(options: SearchOptions, id: string, activeId: string): boolean {
  return id !== activeId && options.shown.length > 1;
}

/** Ticks or unticks `id`; an untick that `canUntick` refuses leaves the options as they were. */
export function toggleShown(options: SearchOptions, id: string, checked: boolean, activeId: string): SearchOptions {
  if (!checked && !canUntick(options, id, activeId)) return options;
  return readOptions({ shown: checked ? [...options.shown, id] : options.shown.filter((s) => s !== id) });
}
