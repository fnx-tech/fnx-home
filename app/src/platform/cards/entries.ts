import type { Language } from '../language/languages';
import type { CardBuiltInCopy, CardFolder, CardSpec, CardWords } from './types';

/** `default` (the card's own design), `solid`, `transparent`, or a colour value from Fenix's ColorSwatchPicker in its css format. */
export type CardSurface = string;
export const SURFACE_DEFAULT = 'default';
export const SURFACE_SOLID = 'solid';
export const SURFACE_TRANSPARENT = 'transparent';

type Options = Record<string, unknown>;

/** A copy the visitor made: its id and the card it is a copy of. */
export interface StoredCopy {
  id: string;
  of: string;
}

/** One card on the page: a plain card, a built-in copy, or a copy the visitor made. */
export interface CardEntry {
  id: string;
  spec: CardSpec;
  words: CardFolder['words'];
  /** The key of this entry's name in the card's words. */
  nameKey: string;
  /** Tells visitor copies apart in their name: the number in their id. */
  suffix: string | undefined;
  builtIn: CardBuiltInCopy<object> | undefined;
  /** A locked built-in copy changes only the card's `copies.openKeys`. */
  locked: boolean;
  canDuplicate: boolean;
  /** The id of the card; the entry's own id for a plain card. */
  cardId: string;
  /** A built-in copy or a copy the visitor made. */
  isCopy: boolean;
  /** A copy the visitor made: the only kind that can be deleted for good. */
  isVisitorCopy: boolean;
}

/** The card's word for `key` in `language`; a key the language lacks shows in English, and one English lacks as the key itself (UI-W3b). */
export function wordOf(entry: CardEntry, language: Language): (key: string) => string {
  const list: CardWords = entry.words[language] ?? {};
  const english: CardWords = entry.words.en ?? {};
  return (key) => list[key] ?? english[key] ?? key;
}

/** The name the visitor sees: the card's or the copy's, and the number of a visitor copy. A card with `nameOf` is named from the options given. */
export function entryLabel(entry: CardEntry, language: Language, options?: unknown): string {
  const own = options === undefined ? undefined : entry.spec.nameOf?.(asOptions(options), language);
  if (own) return own;
  const name = wordOf(entry, language)(entry.nameKey);
  return entry.suffix ? `${name} ${entry.suffix}` : name;
}

export function isOptions(value: unknown): value is Options {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `value` as a plain record, or an empty one when it is not an object. */
export function asOptions(value: unknown): Options {
  return isOptions(value) ? value : {};
}

/** Every card and copy known, removed ones included: a card that declares built-in copies is shown only through them; visitor copies follow. */
export function cardEntries(folders: readonly CardFolder[], copies: readonly StoredCopy[]): CardEntry[] {
  const entries: CardEntry[] = [];
  const seen = new Set<string>();
  const add = (entry: CardEntry) => {
    if (seen.has(entry.id)) return;
    seen.add(entry.id);
    entries.push(entry);
  };
  for (const { spec, words } of folders) {
    if (!spec) continue;
    const canDuplicate = spec.copies !== undefined;
    const builtIn = spec.copies?.builtIn ?? [];
    if (builtIn.length === 0) {
      add({
        id: spec.id,
        spec,
        words,
        nameKey: spec.nameKey,
        suffix: undefined,
        builtIn: undefined,
        locked: false,
        canDuplicate,
        cardId: spec.id,
        isCopy: false,
        isVisitorCopy: false,
      });
      continue;
    }
    for (const copy of builtIn) {
      add({
        id: copy.id,
        spec,
        words,
        nameKey: copy.nameKey ?? spec.nameKey,
        suffix: undefined,
        builtIn: copy,
        locked: true,
        canDuplicate,
        cardId: spec.id,
        isCopy: true,
        isVisitorCopy: false,
      });
    }
  }
  for (const copy of copies) {
    const folder = folders.find((candidate) => candidate.spec?.id === copy.of);
    if (!folder?.spec?.copies) continue;
    const suffix = copy.id.startsWith(`${copy.of}-`) ? copy.id.slice(copy.of.length + 1) : copy.id;
    add({
      id: copy.id,
      spec: folder.spec,
      words: folder.words,
      nameKey: folder.spec.nameKey,
      suffix,
      builtIn: undefined,
      locked: false,
      canDuplicate: true,
      cardId: folder.spec.id,
      isCopy: true,
      isVisitorCopy: true,
    });
  }
  return entries;
}

/** The options an entry draws with, from what is stored. A locked copy keeps its own options; only `openKeys` come from the store. */
export function effectiveOptions(entry: CardEntry, stored: unknown): Options {
  const stock = asOptions(entry.builtIn?.options ?? entry.spec.options?.defaults);
  const saved = isOptions(stored) ? stored : undefined;
  if (!entry.locked) return saved ?? stock;
  const open: Options = {};
  for (const key of entry.spec.copies?.openKeys ?? []) {
    if (saved && key in saved) open[key] = saved[key];
  }
  return { ...stock, ...open };
}

/** `next` as a locked copy may keep it: its current options with only the open keys taken from `next`. */
export function keepOpenKeys(entry: CardEntry, current: Options, next: Options): Options {
  const kept = { ...current };
  for (const key of entry.spec.copies?.openKeys ?? []) {
    if (key in next) kept[key] = next[key];
  }
  return kept;
}

/** The number in `<card-id>-<n>`, or 0 for any other id. */
export function copyNumber(cardId: string, id: string): number {
  const match = id.startsWith(`${cardId}-`) ? /^\d+$/.exec(id.slice(cardId.length + 1)) : null;
  return match ? Number(match[0]) : 0;
}

/**
 * The next `<card-id>-<n>`: one above the highest number any copy of the card has or ever had. `issued` is that highest number ever
 * handed out on this device, so the id of a deleted copy is never made again.
 */
export function nextCopyId(cardId: string, taken: ReadonlySet<string>, issued = 0): string {
  let highest = Math.max(1, issued);
  for (const id of taken) highest = Math.max(highest, copyNumber(cardId, id));
  return `${cardId}-${highest + 1}`;
}

/** The stored highest copy number handed out per card, keeping only well-formed entries. */
export function readIssued(value: unknown): Record<string, number> {
  const issued: Record<string, number> = {};
  if (!isOptions(value)) return issued;
  for (const [cardId, n] of Object.entries(value)) {
    if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) issued[cardId] = n;
  }
  return issued;
}

/** The stored list of copies, keeping only well-formed entries. */
export function readCopies(value: unknown): StoredCopy[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((item): item is StoredCopy => {
    if (!isOptions(item) || typeof item.id !== 'string' || typeof item.of !== 'string' || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export const optionsKey = (id: string) => `card.${id}.options`;
export const surfaceKey = (id: string) => `card.${id}.surface`;
/** The stored list of ids taken off the page. */
export function readHidden(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export const HIDDEN_KEY = 'grid.hidden';
export const HIDDEN_VERSION = 1;
export const COPIES_KEY = 'grid.copies';
export const COPIES_VERSION = 1;
/** Stays on this device and is not part of a settings file: the highest copy number handed out per card, so a deleted copy's id is never made again. */
export const ISSUED_KEY = 'grid.copy-count';
export const ISSUED_VERSION = 1;
/**
 * Version 2 added `solid`. A version 1 value was `transparent` or a colour, and both mean the same now, so it is kept as it is.
 * (Version 1 stored no value for "card", so a visitor who had the plain Card keeps getting the card's own default.)
 */
export const SURFACE_VERSION = 2;
export const upgradeSurface = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
