import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { discoverCards } from '../cards/discover';
import { COPIES_KEY } from '../cards/entries';
import { addedCards, NAME_LIMIT, plainName, removedCards, withAddresses } from './addedCards';
import { createDeviceStore } from './createDeviceStore';
import { createMemoryBackend } from './createMemoryBackend';
import { putFileAs } from './fileArea';
import { SNAPSHOT_FORMAT, type Snapshot } from './snapshot';

/** `btoa` takes no Arabic letters, so the text goes through its UTF-8 bytes. */
const base64Of = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

const folders = discoverCards(['en']);
const fresh = () => createDeviceStore(createMemoryBackend());

function snapshotOf(copies: string[], options: Record<string, unknown> = {}): Snapshot {
  return {
    format: SNAPSHOT_FORMAT,
    version: 1,
    createdAt: '',
    includesFiles: false,
    includesPrivate: false,
    values: [
      { key: COPIES_KEY, v: 1, t: 1, d: copies.map((id) => ({ id, of: 'store-widget' })) },
      ...Object.entries(options).map(([id, d]) => ({ key: `card.${id}.options`, v: 1, t: 1, d })),
    ],
    files: [],
    folders: [],
    rememberedFolders: [],
  };
}
const named = (en: unknown, extra: Record<string, unknown> = {}) => ({
  from: 'file',
  fileId: 'f1',
  info: { name: { en, ar: 'x' } },
  ...extra,
});

describe('plainName', () => {
  it('removes control and direction-changing characters', () => {
    expect(plainName('a\u202Eb\u2066c\u200Fd\u0000e\nf')).toBe('abcd e f');
  });

  it('cuts a long name with an ellipsis and leaves a short one alone', () => {
    const cut = plainName('x'.repeat(500));
    expect([...cut]).toHaveLength(NAME_LIMIT);
    expect(cut.endsWith('…')).toBe(true);
    expect(plainName('Clock')).toBe('Clock');
  });

  it('gives an empty text for anything that is not text', () => {
    expect(plainName(5)).toBe('');
    expect(plainName({})).toBe('');
    expect(plainName('\u202E\u0000')).toBe('');
  });
});

describe('addedCards', () => {
  it('lists nothing when the file adds no card', () => {
    expect(addedCards(snapshotOf([]), folders, 'en', fresh())).toEqual([]);
  });

  it('lists nothing for a copy the device already has', () => {
    const store = fresh();
    store.write(COPIES_KEY, [{ id: 'store-widget-2', of: 'store-widget' }], 1);
    expect(addedCards(snapshotOf(['store-widget-2']), folders, 'en', store)).toEqual([]);
  });

  it('lists a card already on the device when the file gives it another private program file', () => {
    const store = fresh();
    store.write(COPIES_KEY, [{ id: 'store-widget-2', of: 'store-widget' }], 1);
    store.write('card.store-widget-2.options', named('Mine', { fileId: 'mine' }), 1);
    const swap = { 'store-widget-2': named('Swapped', { fileId: 'theirs' }) };
    const listed = [{ id: 'store-widget-2', name: 'Swapped', private: true }];
    expect(addedCards(snapshotOf(['store-widget-2'], swap), folders, 'en', store)).toEqual(listed);
    expect(addedCards(snapshotOf([], swap), folders, 'en', store)).toEqual(listed);
    expect(
      addedCards(snapshotOf(['store-widget-2'], { 'store-widget-2': named('Mine', { fileId: 'mine' }) }), folders, 'en', store),
    ).toEqual([]);
  });

  it('lists one card by the name the file gives it', () => {
    const cards = addedCards(
      snapshotOf(['store-widget-2'], { 'store-widget-2': named('Prayer board', { from: 'store', fileId: '' }) }),
      folders,
      'en',
      fresh(),
    );
    expect(cards).toEqual([{ id: 'store-widget-2', name: 'Prayer board', private: false }]);
  });

  it('lists many cards in the order of the file', () => {
    const ids = ['store-widget-2', 'store-widget-3', 'store-widget-4'];
    expect(addedCards(snapshotOf(ids), folders, 'en', fresh()).map((card) => card.id)).toEqual(ids);
  });

  it('marks a card whose options carry a program file that is not the store kind', () => {
    const cards = addedCards(snapshotOf(['store-widget-2'], { 'store-widget-2': named('Mine') }), folders, 'en', fresh());
    expect(cards[0]?.private).toBe(true);
  });

  it('names the card in the language asked', () => {
    const cards = addedCards(
      snapshotOf(['store-widget-2'], { 'store-widget-2': { ...named('Mine'), info: { name: { en: 'Mine', ar: 'بطاقتي' } } } }),
      folders,
      'ar',
      fresh(),
    );
    expect(cards[0]?.name).toBe('بطاقتي');
  });

  it('cleans a hostile name', () => {
    const hostile = `\u202E<img src=x onerror=alert(1)>\u0000${'z'.repeat(300)}`;
    const [card] = addedCards(snapshotOf(['store-widget-2'], { 'store-widget-2': named(hostile) }), folders, 'en', fresh());
    expect(card?.name.includes('\u202E')).toBe(false);
    expect(card?.name.includes('\u0000')).toBe(false);
    expect(card?.name.startsWith('<img')).toBe(true);
    expect([...(card?.name ?? '')].length).toBeLessThanOrEqual(NAME_LIMIT);
  });

  it('falls back to the app name for a missing, empty or wrongly shaped name, and never throws', () => {
    const odd = {
      'store-widget-2': { from: 'file', fileId: 'f1' },
      'store-widget-3': named(''),
      'store-widget-4': { from: 'file', fileId: 'f1', info: { name: 'plain text' } },
      'store-widget-5': 7,
    };
    const cards = addedCards(snapshotOf(Object.keys(odd), odd), folders, 'en', fresh());
    expect(cards).toHaveLength(4);
    for (const card of cards) expect(card.name).toMatch(/\S/u);
    expect(cards.map((card) => card.name)).not.toContain('plain text');
  });
});

describe('withAddresses', () => {
  const address = { address: 'https://api.example.com', reason: { en: 'r', ar: 'س' }, when: 'w' };
  const widget = (outside: unknown[]) => {
    const info = {
      id: 'w',
      name: { en: 'W', ar: 'و' },
      author: 'Me',
      sizes: [{ w: 2, h: 2 }],
      outside,
      storage: 'none',
      version: '1.0.0',
      entry: 'w.js',
    };
    return `/*! fnx-widget ${JSON.stringify({ ...info, words: { en: {}, ar: {} } })} */\nrun();`;
  };
  const card = { id: 'store-widget-2', name: 'Mine', private: true };
  const listed = (fileId: string, claimed: unknown[], data: string | null) => ({
    ...snapshotOf(['store-widget-2'], { 'store-widget-2': named('Mine', { fileId, info: { outside: claimed } }) }),
    files: data === null ? [] : [{ id: fileId, type: 'text/javascript', data }],
  });

  it("lists the addresses the file's own widget declares, not the ones the settings file claims", async () => {
    const snapshot = listed('f1', [{ address: 'https://evil.example' }], base64Of(widget([address])));
    expect(await withAddresses([card], snapshot)).toEqual([{ ...card, outside: [address] }]);
  });

  it('gives an empty list for a widget that declares no address, and none when the file cannot be read', async () => {
    expect(await withAddresses([card], listed('f1', [], base64Of(widget([]))))).toEqual([{ ...card, outside: [] }]);
    expect(await withAddresses([card], listed('f1', [address], btoa('run();')))).toEqual([card]);
    expect(await withAddresses([card], listed('f1', [address], null))).toEqual([card]);
  });

  it('leaves a card that carries no program file alone', async () => {
    const plain = { id: 'store-widget-2', name: 'Plain', private: false };
    expect(await withAddresses([plain], listed('f1', [], base64Of(widget([address]))))).toEqual([plain]);
  });
});

describe('withAddresses, a file the device already has', () => {
  const widgetWith = (address: string) => {
    const info = {
      id: 'w',
      name: { en: 'W', ar: 'و' },
      author: 'Me',
      sizes: [{ w: 2, h: 2 }],
      outside: [{ address, reason: { en: 'r', ar: 'س' }, when: 'w' }],
      storage: 'none',
      version: '1.0.0',
      entry: 'w.js',
    };
    return `/*! fnx-widget ${JSON.stringify({ ...info, words: { en: {}, ar: {} } })} */\nrun();`;
  };

  it("reads the device's file, which the restore keeps, and not the settings file's copy of the same id", async () => {
    await putFileAs('kept-id', new NodeBlob([widgetWith('https://device.example')]) as unknown as Blob);
    const snapshot: Snapshot = {
      ...snapshotOf(['store-widget-2'], { 'store-widget-2': named('Mine', { fileId: 'kept-id' }) }),
      files: [{ id: 'kept-id', type: 'text/javascript', data: base64Of(widgetWith('https://file.example')) }],
    };
    const [card] = await withAddresses([{ id: 'store-widget-2', name: 'Mine', private: true }], snapshot);
    expect(card?.outside?.map((entry) => entry.address)).toEqual(['https://device.example']);
  });
});

describe('removedCards', () => {
  const deviceWith = (copies: string[], options: Record<string, unknown> = {}) => {
    const store = fresh();
    store.write(
      COPIES_KEY,
      copies.map((id) => ({ id, of: 'store-widget' })),
      1,
    );
    for (const [id, d] of Object.entries(options)) store.write(`card.${id}.options`, d, 1);
    return store;
  };

  it('lists the copies on the device that the file does not have, by name and id', () => {
    const store = deviceWith(['store-widget-2', 'store-widget-3'], { 'store-widget-3': named('My board') });
    expect(removedCards(snapshotOf(['store-widget-2']), folders, 'en', store)).toEqual([{ id: 'store-widget-3', name: 'My board' }]);
  });

  it("names a copy by the app's own name when its options give none", () => {
    const [card] = removedCards(snapshotOf([]), folders, 'en', deviceWith(['store-widget-2']));
    expect(card?.id).toBe('store-widget-2');
    expect(card?.name).not.toBe('');
  });

  it('lists nothing when the file lists every copy, or has no list of copies at all', () => {
    const store = deviceWith(['store-widget-2']);
    expect(removedCards(snapshotOf(['store-widget-2']), folders, 'en', store)).toEqual([]);
    expect(removedCards({ ...snapshotOf([]), values: [] }, folders, 'en', store)).toEqual([]);
  });

  it('cleans a hostile name', () => {
    const store = deviceWith(['store-widget-2'], { 'store-widget-2': named('A\u202Eb\nc') });
    expect(removedCards(snapshotOf([]), folders, 'en', store)[0]?.name).toBe('Ab c');
  });
});
