import { useState } from 'react';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { inLanguage, type Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import type { StoreClient } from '../../platform/widgets/client';
import { ensureKept, type KeepFailure } from '../../platform/widgets/fileKeeper';
import type { PrivateDeps } from '../../platform/widgets/privateWidget';
import { useBetaChoice } from '../../platform/widgets/useBetaChoice';
import { type StoreListState, useStoreList } from '../../platform/widgets/useStoreList';
import { type AddedCopy, addedCopies, type KeptPrivate, privateRecord, type StoreTile, storeRecord, storeTiles } from './storeTab';
import { useAddWidget } from './useAddWidget';

/** What the tab reads and writes outside the page; the browser's own when left out (tests pass memory ones). */
export interface StoreTabDeps {
  client?: StoreClient;
  keeper?: PrivateDeps;
  /** Where the Show Beta widgets switch is kept; the app's own when left out. */
  store?: DeviceStore;
}

export interface StoreTabOptions {
  settings: CardSettings;
  language: Language;
  /** The gallery's search box text. */
  query: string;
  onAdded?: (id: string) => void;
  deps?: StoreTabDeps;
}

export interface StoreTabView {
  list: StoreListState & { reload: () => void };
  beta: boolean;
  setBeta: (on: boolean) => void;
  collections: { id: string; label: string }[];
  collection: string;
  setCollection: (id: string) => void;
  tiles: StoreTile[];
  /** Whether a copy of this tile's widget, on the channel the tile is of, is on the page or off it. */
  isAdded: (tile: StoreTile) => boolean;
  yours: AddedCopy[];
  /** The tile being downloaded, by key. */
  adding: string | undefined;
  /** The last store add that failed, with the widget's name. */
  problem: { name: string; reason: KeepFailure } | undefined;
  addFromStore: (tile: StoreTile) => Promise<void>;
  addPrivate: (kept: KeptPrivate) => void;
}

/** The Store tab's state: the list, its filters, the visitor's own widgets, and the two ways to add one. */
export function useStoreTab({ settings, language, query, onAdded, deps }: StoreTabOptions): StoreTabView {
  const list = useStoreList(deps?.client);
  const [beta, setBeta] = useBetaChoice(deps?.store);
  const [collection, setCollection] = useState('');
  const [adding, setAdding] = useState<string | undefined>();
  const [problem, setProblem] = useState<StoreTabView['problem']>();
  const addWidget = useAddWidget(settings, onAdded);

  const needle = query.trim().toLocaleLowerCase(language);
  const store = list.status === 'ready' ? list.store : undefined;
  const tiles = store ? storeTiles(store, { beta, collection, needle, language }) : [];
  const collections = (store?.collections ?? []).map((item) => ({ id: item.id, label: inLanguage({ ...item.name }, language) }));
  const copies = addedCopies(settings);
  const addedChannels = new Set(
    copies.filter((copy) => copy.options.from === 'store').map((copy) => `${copy.options.id}:${copy.options.tier}`),
  );
  const yours = copies.filter((copy) => !needle || copy.label.toLocaleLowerCase(language).includes(needle));

  async function addFromStore(tile: StoreTile) {
    setAdding(tile.key);
    setProblem(undefined);
    try {
      const kept = await ensureKept(
        { id: tile.id, version: tile.entry.version, file: tile.entry.file, sha256: tile.entry.sha256 },
        deps?.keeper,
      );
      if (kept.ok) addWidget(storeRecord(tile));
      else setProblem({ name: tile.name, reason: kept.reason });
    } catch {
      // The device's storage threw while keeping the file; it is the same problem as a refusal to keep it.
      setProblem({ name: tile.name, reason: 'storage' });
    } finally {
      setAdding(undefined);
    }
  }

  return {
    list,
    beta,
    setBeta,
    collections,
    collection,
    setCollection,
    tiles,
    isAdded: (tile) => addedChannels.has(`${tile.id}:${tile.tier}`),
    yours,
    adding,
    problem,
    addFromStore,
    addPrivate: (kept) => void addWidget(privateRecord(kept)),
  };
}
