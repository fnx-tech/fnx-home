import { type CopyInfo, DEFAULT_OPTIONS, type StoreWidgetOptions } from '../../cards/store-widget/options';
import { isOptions } from '../../platform/cards/entries';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { inLanguage, type Language } from '../../platform/language/languages';
import type { PrivateResult } from '../../platform/widgets/privateWidget';
import type { Store, StoreEntry, Tier, WidgetInfo } from '../../platform/widgets/types';
import { compareVersions } from '../../platform/widgets/updates';

/** The id of the card whose copies run added widgets. */
export const STORE_WIDGET_CARD = 'store-widget';

/** Where a "Report this widget" link goes; the widget's id and version are added as query fields. */
export const REPORT_ADDRESS = 'https://github.com/fnx-tech/fnx-home-widgets/issues/new';
const REPORT_TEMPLATE = 'report-widget.yml';

export function reportAddress(id: string, version: string): string {
  const address = new URL(REPORT_ADDRESS);
  address.searchParams.set('template', REPORT_TEMPLATE);
  address.searchParams.set('widget-id', id);
  address.searchParams.set('version', version);
  return address.href;
}

/** One version of a store widget the Store tab offers: Stable, or the newer Beta. */
export interface StoreTile {
  key: string;
  id: string;
  tier: Tier;
  /** The GitHub account that owns the widget's repository. */
  owner: string;
  entry: StoreEntry;
  name: string;
}

export interface TileFilter {
  beta: boolean;
  /** A collection's id; empty for all. */
  collection: string;
  needle: string;
  language: Language;
}

/**
 * The tiles to draw: each Stable version, plus the newest Beta version of a widget when Beta is on and it is newer than the Stable
 * one. A widget or version the withdraw list names gets no tile. A collection keeps only its own widgets; the search matches the name and the author.
 */
export function storeTiles(store: Store, { beta, collection, needle, language }: TileFilter): StoreTile[] {
  const inCollection = collection ? new Set(store.collections.find((item) => item.id === collection)?.widgets ?? []) : undefined;
  const tiles: StoreTile[] = [];
  for (const widget of store.widgets) {
    if (inCollection && !inCollection.has(widget.id)) continue;
    const withdrawn = (version: string) =>
      store.withdraw.some((entry) => entry.id === widget.id && (entry.version === undefined || entry.version === version));
    const offered: [Tier, StoreEntry][] = [];
    if (widget.stable) offered.push(['stable', widget.stable]);
    if (beta && (!widget.stable || compareVersions(widget.beta.version, widget.stable.version) > 0)) offered.push(['beta', widget.beta]);
    for (const [tier, entry] of offered) {
      if (withdrawn(entry.version)) continue;
      const name = inLanguage({ ...entry.name }, language);
      const found = !needle || [name, entry.author].some((text) => text.toLocaleLowerCase(language).includes(needle));
      if (found) tiles.push({ key: `${widget.id}@${entry.version}`, id: widget.id, tier, owner: widget.owner, entry, name });
    }
  }
  return tiles;
}

const infoOf = (source: { name: CopyInfo['name']; author: string; sizes: CopyInfo['sizes']; outside: CopyInfo['outside'] }): CopyInfo => ({
  name: source.name,
  author: source.author,
  sizes: source.sizes,
  outside: source.outside,
});

/** The options of a new copy that runs a store widget. */
export function storeRecord(tile: StoreTile): StoreWidgetOptions {
  const { entry } = tile;
  return {
    ...DEFAULT_OPTIONS,
    id: tile.id,
    from: 'store',
    version: entry.version,
    tier: tile.tier,
    file: entry.file,
    sha256: entry.sha256,
    info: infoOf(entry),
  };
}

export type KeptPrivate = Extract<PrivateResult, { ok: true }>;

/** The options of a new copy that runs a widget the visitor gave as a link or a file. */
export function privateRecord(kept: KeptPrivate): StoreWidgetOptions {
  return {
    ...DEFAULT_OPTIONS,
    id: kept.info.id,
    from: kept.source,
    version: kept.info.version,
    fileId: kept.fileId,
    info: infoOf(kept.info),
  };
}

/** What a kept private widget shows before it is added: the same fields as `WidgetInfo`, as the review draws them. */
export type ReviewInfo = Pick<WidgetInfo, 'name' | 'author' | 'sizes' | 'outside' | 'version'>;

/** One copy of the host card that runs an added widget. */
export interface AddedCopy {
  id: string;
  label: string;
  onPage: boolean;
  options: StoreWidgetOptions;
}

/** The copies of the host card that have a widget set; the card's own empty entry is not one. */
export function addedCopies(settings: Pick<CardSettings, 'entries' | 'storedOptions'>): AddedCopy[] {
  const copies: AddedCopy[] = [];
  for (const entry of settings.entries) {
    if (entry.cardId !== STORE_WIDGET_CARD) continue;
    const stored = settings.storedOptions(entry.id);
    if (!isOptions(stored)) continue;
    const options = { ...DEFAULT_OPTIONS, ...stored } as StoreWidgetOptions;
    if (options.id !== '') copies.push({ id: entry.id, label: entry.label, onPage: entry.onPage, options });
  }
  return copies;
}
