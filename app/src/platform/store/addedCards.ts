import { asOptions, type CardEntry, COPIES_KEY, COPIES_VERSION, cardEntries, entryLabel, optionsKey, readCopies } from '../cards/entries';
import type { CardFolder } from '../cards/types';
import type { Language } from '../language/languages';
import { readEmbeddedWidget } from '../widgets/privateWidget';
import type { OutsideAddress } from '../widgets/types';
import type { DeviceStore } from './DeviceStore';
import { getFileBlob } from './fileArea';
import type { Snapshot } from './snapshot';

/** The longest a name from a file is shown, in characters. */
export const NAME_LIMIT = 40;

const OPTIONS_OF = /^card\.([a-z0-9][a-z0-9-]{0,59})\.options$/;
// Control characters and line separators become a space; the marks that turn text around or hide it (direction marks, embeddings, overrides, isolates, zero-width space, byte-order mark) are dropped. The joiners Arabic-script words use are kept.
const SPACED = /[\p{Cc}\p{Zl}\p{Zp}]/gu;
const DROPPED = /[\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

/** A name from a file as plain text: control and direction-changing characters removed, spaces collapsed, cut at `NAME_LIMIT` characters with an ellipsis. Empty when nothing is left. */
export function plainName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const text = raw.replace(DROPPED, '').replace(SPACED, ' ').replace(/\s+/gu, ' ').trim();
  const letters = [...text];
  return letters.length > NAME_LIMIT
    ? `${letters
        .slice(0, NAME_LIMIT - 1)
        .join('')
        .trimEnd()}…`
    : text;
}

/** A card a restore would put on the page, or give another person's program file. */
export interface AddedCard {
  id: string;
  /** Plain text. The name the file gives the card, or the app's own name for that kind of card when the file gives none. */
  name: string;
  /** True when the card carries a program file from the person who made the file. */
  private: boolean;
  /** Set by `withAddresses` on a private card: the addresses its widget file declares. Absent when the file cannot be read. */
  outside?: OutsideAddress[];
}

/** True when a card's saved options point at a kept program file that is not from the store: the store kind has its file cleared on restore. */
function carriesCode(options: unknown): boolean {
  const { from, fileId } = asOptions(options);
  return typeof fileId === 'string' && fileId !== '' && from !== 'store';
}

function nameFromFile(entry: CardEntry, options: unknown, language: Language): string {
  try {
    return plainName(entry.spec.nameOf?.(asOptions(options), language));
  } catch {
    // The options came from a file and may be of any shape.
    return '';
  }
}

/** The program file a card on this device runs now; '' when it has none. */
function fileIdHere(store: DeviceStore, id: string): string {
  try {
    const { fileId } = asOptions((JSON.parse(store.readRaw(optionsKey(id)) ?? '{}') as { d?: unknown }).d);
    return typeof fileId === 'string' ? fileId : '';
  } catch {
    return '';
  }
}

/**
 * The cards a restore would add: the copies its `grid.copies` lists that the device does not have, in the file's order, and the cards
 * already on the device whose program file it replaces with a private one.
 * Names come from the file and are cleaned; a card the file gives no usable name is named as the app names that kind of card.
 */
export function addedCards(snapshot: Snapshot, folders: readonly CardFolder[], language: Language, store: DeviceStore): AddedCard[] {
  const listed = readCopies(snapshot.values.find((item) => item.key === COPIES_KEY)?.d);
  const here = readCopies(store.readEntry<unknown>(COPIES_KEY, { version: COPIES_VERSION })?.value);
  const have = new Set(here.map((copy) => copy.id));
  const fresh = listed.filter((copy) => !have.has(copy.id));
  const freshIds = new Set(fresh.map((copy) => copy.id));
  const optionsOf = new Map<string, unknown>();
  for (const item of snapshot.values) {
    const id = OPTIONS_OF.exec(item.key)?.[1];
    if (id !== undefined) optionsOf.set(id, item.d);
  }
  const newCode = (id: string) => carriesCode(optionsOf.get(id)) && asOptions(optionsOf.get(id)).fileId !== fileIdHere(store, id);
  return cardEntries(folders, [...here, ...fresh])
    .filter((entry) => (entry.isVisitorCopy && freshIds.has(entry.id)) || newCode(entry.id))
    .map((entry) => {
      const options = optionsOf.get(entry.id);
      return {
        id: entry.id,
        name: nameFromFile(entry, options, language) || entryLabel(entry, language),
        private: carriesCode(options),
      };
    });
}

/** A card on this device that a restore takes off the page. */
export interface RemovedCard {
  id: string;
  /** Plain text. The name the card's saved options give it, or the app's own name for that kind of card. */
  name: string;
}

/** The options a card on this device holds now; undefined when it has none. */
function optionsHere(store: DeviceStore, id: string): unknown {
  try {
    return (JSON.parse(store.readRaw(optionsKey(id)) ?? 'null') as { d?: unknown } | null)?.d;
  } catch {
    return undefined;
  }
}

/**
 * The copies on this device that a restore removes: the restore replaces the device's list of copies with the file's, so a copy
 * the visitor added since, which the file does not list, leaves the page. A file with no list of copies leaves the device's list alone.
 */
export function removedCards(snapshot: Snapshot, folders: readonly CardFolder[], language: Language, store: DeviceStore): RemovedCard[] {
  const item = snapshot.values.find((value) => value.key === COPIES_KEY);
  if (!item) return [];
  const listed = new Set(readCopies(item.d).map((copy) => copy.id));
  const here = readCopies(store.readEntry<unknown>(COPIES_KEY, { version: COPIES_VERSION })?.value);
  return cardEntries(folders, here)
    .filter((entry) => entry.isVisitorCopy && !listed.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      name: nameFromFile(entry, optionsHere(store, entry.id), language) || entryLabel(entry, language),
    }));
}

/**
 * The widget file a private card would run, the one a restore will use: a file already on the device keeps its content, so it comes
 * before the snapshot's own copy of the same id. Null when neither can be read.
 */
async function widgetFileText(snapshot: Snapshot, fileId: string): Promise<string | null> {
  const onDevice = await getFileBlob(fileId).catch(() => undefined);
  if (onDevice) return onDevice.text().catch(() => null);
  const carried = snapshot.files.find((file) => file.id === fileId);
  if (carried) {
    try {
      return new TextDecoder().decode(Uint8Array.from(atob(carried.data), (letter) => letter.charCodeAt(0)));
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * The private cards with the addresses their widget file declares, read from the file the restore will use:
 * never from the options the settings file gives. A card whose file cannot be read stays without `outside`.
 */
export async function withAddresses(cards: AddedCard[], snapshot: Snapshot): Promise<AddedCard[]> {
  const fileOf = new Map<string, unknown>();
  for (const item of snapshot.values) {
    const id = OPTIONS_OF.exec(item.key)?.[1];
    if (id !== undefined) fileOf.set(id, asOptions(item.d).fileId);
  }
  return Promise.all(
    cards.map(async (card) => {
      const fileId = fileOf.get(card.id);
      if (!card.private || typeof fileId !== 'string') return card;
      const text = await widgetFileText(snapshot, fileId);
      const widget = text === null ? null : readEmbeddedWidget(text);
      return widget ? { ...card, outside: widget.info.outside } : card;
    }),
  );
}
