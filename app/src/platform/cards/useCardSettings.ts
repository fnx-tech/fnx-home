import { useState, useSyncExternalStore } from 'react';
import type { Language } from '../language/languages';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import {
  type CardEntry,
  type CardSurface,
  COPIES_KEY,
  COPIES_VERSION,
  cardEntries,
  copyNumber,
  effectiveOptions,
  entryLabel,
  HIDDEN_KEY,
  HIDDEN_VERSION,
  ISSUED_KEY,
  ISSUED_VERSION,
  keepOpenKeys,
  nextCopyId,
  optionsKey,
  readCopies,
  readHidden,
  readIssued,
  type StoredCopy,
  SURFACE_DEFAULT,
  SURFACE_VERSION,
  surfaceKey,
  upgradeSurface,
} from './entries';
import type { CardFolder } from './types';

/** What the card list needs to draw: the copies, and what is stored for each card or copy. */
export interface CardData {
  copies: readonly StoredCopy[];
  /** The ids taken off the page, stored at `grid.hidden`. Left out, nothing is hidden. */
  hidden?: readonly string[];
  /** What is stored at `card.<id>.options`, or undefined; `effectiveOptions` turns it into what the card draws with. */
  storedOptions: (id: string) => unknown;
  surfaceOf: (id: string) => CardSurface;
  /** Stores new options for a card or copy; left out, a card can't change its own options from its face. */
  setOptions?: (id: string, next: Record<string, unknown>) => void;
}

/** One card or copy known to the page, on it or removed. */
export interface SettingsEntry extends CardEntry {
  /** The name the visitor sees, in the language given to `useCardSettings`. */
  label: string;
  onPage: boolean;
}

export interface CardSettings extends CardData {
  /** Every card and copy known, removed ones included: plain cards, built-in copies, then the visitor's copies. */
  entries: readonly SettingsEntry[];
  /** The ids taken off the page. */
  hidden: readonly string[];
  setOptions: (id: string, next: Record<string, unknown>) => void;
  setSurface: (id: string, surface: CardSurface) => void;
  /** Makes an editable copy with the same options and surface; returns its id, or undefined when the card allows no copies. */
  duplicate: (id: string) => string | undefined;
  /** Takes a card or copy off the page. Nothing is deleted: its options, surface and the copy itself stay. */
  hide: (id: string) => void;
  /** Puts a card or copy back on the page. */
  show: (id: string) => void;
  /** Makes a new visitor copy of a card that allows copies, with `options` stored as given (the card's defaults when left out); returns its id (on the page), or undefined when the card allows no copies. */
  addCopy: (cardId: string, options?: Record<string, unknown>) => string | undefined;
  /** Deletes a copy the visitor made for good, with its stored options and surface. Built-in copies and plain cards can't be deleted. */
  deleteCopy: (id: string) => void;
  /** True when the card allows copies, or when it is a single-instance card that is not on the page. */
  canAdd: (cardId: string) => boolean;
}

/** Everything the store holds for the cards on the page, as plain data. */
interface Stored {
  copies: StoredCopy[];
  hidden: string[];
  options: Record<string, unknown>;
  surfaces: Record<string, string>;
}

function readStoredCopies(store: DeviceStore): StoredCopy[] {
  return readCopies(store.readEntry<StoredCopy[]>(COPIES_KEY, { version: COPIES_VERSION })?.value);
}

/** The ids off the page: the stored list when the visitor ever hid or showed a card, otherwise the cards that start hidden (`defaultHidden`). */
function readStoredHidden(store: DeviceStore, folders: readonly CardFolder[]): string[] {
  const stored = store.readEntry<string[]>(HIDDEN_KEY, { version: HIDDEN_VERSION });
  if (stored) return readHidden(stored.value);
  return cardEntries(folders, [])
    .filter((entry) => entry.spec.defaultHidden)
    .map((entry) => entry.id);
}

function readAll(store: DeviceStore, folders: readonly CardFolder[]): Stored {
  const copies = readStoredCopies(store);
  const options: Record<string, unknown> = {};
  const surfaces: Record<string, string> = {};
  for (const entry of cardEntries(folders, copies)) {
    const spec = entry.spec.options;
    const saved = spec ? store.readEntry<object>(optionsKey(entry.id), { version: spec.version, upgrade: spec.upgrade })?.value : undefined;
    if (saved !== undefined) options[entry.id] = saved;
    const surface = store.readEntry<unknown>(surfaceKey(entry.id), { version: SURFACE_VERSION, upgrade: upgradeSurface })?.value;
    if (typeof surface === 'string' && surface !== '') surfaces[entry.id] = surface;
  }
  return { copies, hidden: readStoredHidden(store, folders), options, surfaces };
}

/** Raises each card's stored copy counter to the highest number in `copies`, so an id that was in a stored list is never made again once it leaves it. */
function raiseIssued(store: DeviceStore, copies: readonly StoredCopy[]): void {
  const issued = readIssued(store.read<unknown>(ISSUED_KEY, { version: ISSUED_VERSION }));
  let changed = false;
  for (const copy of copies) {
    const n = copyNumber(copy.of, copy.id);
    if (n > (issued[copy.of] ?? 0)) {
      issued[copy.of] = n;
      changed = true;
    }
  }
  if (changed) store.write(ISSUED_KEY, issued, ISSUED_VERSION);
}

/** Listens to the copies list and to the options and surface of every card on the page, including copies made later. */
function subscribeAll(store: DeviceStore, folders: readonly CardFolder[], onChange: () => void): () => void {
  let idStops: (() => void)[] = [];
  const listenToCards = () => {
    for (const stop of idStops) stop();
    idStops = cardEntries(folders, readStoredCopies(store)).flatMap((entry) => [
      store.subscribe(optionsKey(entry.id), onChange),
      store.subscribe(surfaceKey(entry.id), onChange),
    ]);
  };
  listenToCards();
  const stopCopies = store.subscribe(COPIES_KEY, () => {
    raiseIssued(store, readStoredCopies(store));
    listenToCards();
    onChange();
  });
  const stopHidden = store.subscribe(HIDDEN_KEY, onChange);
  return () => {
    stopCopies();
    stopHidden();
    for (const stop of idStops) stop();
  };
}

/** What `useSyncExternalStore` needs for one store: a `subscribe` that never changes, and a snapshot read again only after a change. */
interface Source {
  store: DeviceStore;
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => string;
}

function createSource(store: DeviceStore, folders: readonly CardFolder[]): Source {
  const listeners = new Set<() => void>();
  let stop: (() => void) | undefined;
  let cached: string | undefined;
  const notify = () => {
    cached = undefined;
    for (const listener of [...listeners]) listener();
  };
  return {
    store,
    subscribe: (onChange) => {
      listeners.add(onChange);
      if (listeners.size === 1) {
        cached = undefined;
        stop = subscribeAll(store, folders, notify);
      }
      return () => {
        listeners.delete(onChange);
        if (listeners.size === 0) {
          stop?.();
          stop = undefined;
          cached = undefined;
        }
      };
    },
    getSnapshot: () => {
      // a cached value is only trusted while subscribed, because only then is every change seen
      if (stop === undefined) return JSON.stringify(readAll(store, folders));
      cached ??= JSON.stringify(readAll(store, folders));
      return cached;
    },
  };
}

/** Keeps every card's options and surface, and the list of copies, in the device store (FT-T1). */
export function useCardSettings(folders: readonly CardFolder[], store: DeviceStore = deviceStore, language: Language = 'en'): CardSettings {
  // The React Compiler caches what render computes from `store`, so everything is derived from this one snapshot (a string, so it is stable until the data changes).
  // One source per store, so the subscriptions are made once; the folders are taken as they are on the first render (the card list does not change while the page is open).
  const [held, setHeld] = useState(() => createSource(store, folders));
  let source = held;
  if (held.store !== store) {
    source = createSource(store, folders);
    setHeld(source);
  }
  const snapshot = useSyncExternalStore(source.subscribe, source.getSnapshot);
  const { copies, hidden, options, surfaces }: Stored = JSON.parse(snapshot);
  const entries: SettingsEntry[] = cardEntries(folders, copies).map((entry) => ({
    ...entry,
    label: entryLabel(entry, language, effectiveOptions(entry, options[entry.id])),
    onPage: !hidden.includes(entry.id),
  }));
  const entryOf = (id: string) => entries.find((entry) => entry.id === id);
  // Actions run later than the render that made them (an Undo toast, a confirm), so they read the store as it is then, not the snapshot above.
  const entryNow = (id: string) => cardEntries(folders, readStoredCopies(store)).find((entry) => entry.id === id);
  const storedOptions = (id: string): unknown => options[id];
  const surfaceOf = (id: string): CardSurface => surfaces[id] ?? SURFACE_DEFAULT;

  /** Stores a new visitor copy of `cardId` with the given options and surface; the new id is not hidden. */
  const createCopy = (cardId: string, copyOptions: object | undefined, surface: CardSurface): string => {
    const current = readStoredCopies(store);
    const known = cardEntries(folders, current);
    const taken = new Set([...known.map((other) => other.id), ...folders.flatMap((folder) => (folder.spec ? [folder.spec.id] : []))]);
    const issued = readIssued(store.read<unknown>(ISSUED_KEY, { version: ISSUED_VERSION }));
    const copyId = nextCopyId(cardId, taken, issued[cardId]);
    store.write(ISSUED_KEY, { ...issued, [cardId]: Number(copyId.slice(cardId.length + 1)) }, ISSUED_VERSION);
    const version = known.find((entry) => entry.cardId === cardId)?.spec.options?.version;
    if (version !== undefined && copyOptions !== undefined) store.write(optionsKey(copyId), copyOptions, version);
    if (surface !== SURFACE_DEFAULT) store.write(surfaceKey(copyId), surface, SURFACE_VERSION);
    store.write(COPIES_KEY, [...current, { id: copyId, of: cardId }], COPIES_VERSION);
    return copyId;
  };

  return {
    copies,
    hidden,
    entries,
    storedOptions,
    surfaceOf,
    setOptions: (id, next) => {
      const entry = entryOf(id);
      const spec = entry?.spec.options;
      if (!entry || !spec) return;
      const value = entry.locked ? keepOpenKeys(entry, effectiveOptions(entry, storedOptions(id)), next) : next;
      store.write(optionsKey(id), value, spec.version);
    },
    setSurface: (id, surface) => {
      if (surface === SURFACE_DEFAULT) store.remove(surfaceKey(id));
      else store.write(surfaceKey(id), surface, SURFACE_VERSION);
    },
    duplicate: (id) => {
      const entry = entryOf(id);
      if (!entry?.canDuplicate) return undefined;
      return createCopy(entry.spec.id, effectiveOptions(entry, storedOptions(id)), surfaceOf(id));
    },
    hide: (id) => {
      const current = readStoredHidden(store, folders);
      if (!entryNow(id) || current.includes(id)) return;
      store.write(HIDDEN_KEY, [...current, id], HIDDEN_VERSION);
    },
    show: (id) => {
      const current = readStoredHidden(store, folders);
      if (!current.includes(id)) return;
      store.write(
        HIDDEN_KEY,
        current.filter((other) => other !== id),
        HIDDEN_VERSION,
      );
    },
    addCopy: (cardId, options) => {
      const folder = folders.find((candidate) => candidate.spec?.id === cardId);
      if (!folder?.spec?.copies) return undefined;
      return createCopy(cardId, options ?? folder.spec.options?.defaults, SURFACE_DEFAULT);
    },
    deleteCopy: (id) => {
      if (!entryNow(id)?.isVisitorCopy) return;
      raiseIssued(store, readStoredCopies(store));
      store.write(
        COPIES_KEY,
        readStoredCopies(store).filter((copy) => copy.id !== id),
        COPIES_VERSION,
      );
      store.remove(optionsKey(id));
      store.remove(surfaceKey(id));
      const current = readStoredHidden(store, folders);
      if (current.includes(id)) {
        store.write(
          HIDDEN_KEY,
          current.filter((other) => other !== id),
          HIDDEN_VERSION,
        );
      }
    },
    canAdd: (cardId) => {
      const own = entries.filter((entry) => entry.cardId === cardId);
      const spec = own[0]?.spec;
      if (!spec) return false;
      return spec.copies !== undefined || !own.some((entry) => entry.onPage);
    },
  };
}
