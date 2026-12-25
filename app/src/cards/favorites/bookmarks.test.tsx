import { TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import type { ExtensionBridge, ExtensionResult } from '../../platform/extension/bridge';
import { card } from './card';
import { favoritesMenu } from './menu';
import { OptionsPart } from './OptionsPart';
import { BUILT_IN, DEFAULTS, type FavoritesOptions, readOptions } from './options';
import { SourcePicker } from './SourcePicker';
import ar from './words/ar.json';
import en from './words/en.json';

const fake = vi.hoisted(() => {
  const bridge = {
    hello: async (): Promise<unknown> => ({ ok: true, data: { extensionVersion: '0.1.0', browser: 'chrome' } }),
    permission: async (): Promise<unknown> => ({ ok: true, data: 'granted' }),
    requestPermission: async (): Promise<unknown> => ({ ok: true, data: true }),
    folders: async (): Promise<unknown> => ({ ok: true, data: [] }),
    list: async (_folderId: string): Promise<unknown> => ({ ok: true, data: { folder: { id: '12', title: 'News' }, bookmarks: [] } }),
  };
  return { bridge, calls: [] as string[] };
});
vi.mock('../../platform/extension/bridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../platform/extension/bridge')>();
  const track =
    <A extends unknown[], R>(name: string, run: (...args: A) => R) =>
    (...args: A): R => {
      fake.calls.push(name);
      return run(...args);
    };
  return {
    ...actual,
    extensionBridge: {
      hello: track('hello', () => fake.bridge.hello()),
      permission: track('permission', () => fake.bridge.permission()),
      requestPermission: track('requestPermission', () => fake.bridge.requestPermission()),
      folders: track('folders', () => fake.bridge.folders()),
      list: track('list', (id: string) => fake.bridge.list(id)),
    },
  };
});

const words = en as Record<string, string>;
const t = (key: string) => words[key] ?? key;
const ok = <T,>(data: T): ExtensionResult<T> => ({ ok: true, data });

const FROM_FOLDER: FavoritesOptions = {
  ...DEFAULTS,
  nameKey: undefined,
  name: 'News',
  source: { kind: 'bookmarks', folderId: '12', folderName: 'News' },
  // the strip's own sites are kept but not shown while a folder is the source
  sites: [{ id: 'mine', address: 'https://mine.example/', name: 'Mine' }],
};

function box(options: FavoritesOptions, preview = false): CardBox {
  return { w: 12, h: 1, size: '12x1', language: 'en', t, id: 'favorites-test', options, preview };
}

function show(options: FavoritesOptions, preview = false) {
  render(<TooltipProvider>{card.render(box(options, preview))}</TooltipProvider>);
}

beforeEach(() => {
  fake.calls.length = 0;
  fake.bridge.hello = async () => ok({ extensionVersion: '0.1.0', browser: 'chrome' });
  fake.bridge.permission = async () => ok('granted');
  fake.bridge.requestPermission = async () => ok(true);
  fake.bridge.folders = async () => ok([]);
  fake.bridge.list = async () =>
    ok({
      folder: { id: '12', title: 'News' },
      bookmarks: [
        { id: '20', title: 'Daily News', url: 'https://news.example/' },
        { id: '21', title: 'Weather', url: 'http://weather.example/today' },
      ],
    });
});

// jsdom has no scrollIntoView, which Radix's Select calls when its list opens
Element.prototype.scrollIntoView ??= () => {};

afterEach(cleanup);

describe('a strip from a bookmark folder', () => {
  it("shows the folder's bookmarks as links, in their order, and not the strip's own sites", async () => {
    show(FROM_FOLDER);
    expect(await screen.findByRole('link', { name: 'Daily News' })).toHaveAttribute('href', 'https://news.example/');
    expect(screen.getByRole('link', { name: 'Weather' })).toHaveAttribute('href', 'http://weather.example/today');
    expect(screen.queryByRole('link', { name: 'Mine' })).toBeNull();
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Daily News', 'Weather']);
    expect(fake.calls).toEqual(['hello', 'permission', 'list']);
  });

  it('says it needs the extension when none answers, with no store link while none is set', async () => {
    fake.bridge.hello = async () => ({ ok: false, reason: 'no-extension' });
    show(FROM_FOLDER);
    expect(await screen.findByText(en['card.favorites.bookmarks.none.title'])).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en['card.favorites.bookmarks.none.install'] })).toBeNull();
    expect(fake.calls).toEqual(['hello']);
  });

  it('offers "Allow bookmarks" when the permission is not granted, and asks the extension to open its window', async () => {
    fake.bridge.permission = async () => ok('not-granted');
    show(FROM_FOLDER);
    fireEvent.click(await screen.findByRole('button', { name: en['card.favorites.bookmarks.permission.allow'] }));
    await waitFor(() => expect(fake.calls).toContain('requestPermission'));
    expect(fake.calls).not.toContain('list');
  });

  it('says the folder is gone, and that a refused permission asks again', async () => {
    fake.bridge.list = async () => ({ ok: false, reason: 'not-found' });
    show(FROM_FOLDER);
    expect(await screen.findByText(en['card.favorites.bookmarks.missing.title'])).toBeInTheDocument();
    cleanup();
    fake.bridge.list = async () => ({ ok: false, reason: 'permission-needed' });
    show(FROM_FOLDER);
    expect(await screen.findByRole('button', { name: en['card.favorites.bookmarks.permission.allow'] })).toBeInTheDocument();
  });

  it('says so when the folder is empty, and reads it again when the visitor comes back to the page', async () => {
    fake.bridge.list = async () => ok({ folder: { id: '12', title: 'News' }, bookmarks: [] });
    show(FROM_FOLDER);
    expect(await screen.findByText(en['card.favorites.bookmarks.empty.title'])).toBeInTheDocument();
    fake.bridge.list = async () =>
      ok({ folder: { id: '12', title: 'News' }, bookmarks: [{ id: '30', title: 'New one', url: 'https://new.example/' }] });
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByRole('link', { name: 'New one' })).toBeInTheDocument();
  });

  it('asks the extension nothing in a still preview', () => {
    show(FROM_FOLDER, true);
    expect(fake.calls).toEqual([]);
  });

  it('adds no edit or remove rows to the right-click menu, even for an address the strip also has by hand', () => {
    const rows = favoritesMenu(
      { options: FROM_FOLDER, t } as unknown as Parameters<typeof favoritesMenu>[0],
      { setOptions: vi.fn(), locked: false, target: { href: 'https://mine.example/' } } as unknown as Parameters<typeof favoritesMenu>[1],
    );
    expect(rows).toEqual([]);
  });
});

describe('the built-in strips and strips by hand', () => {
  it('never ask the extension anything', () => {
    for (const copy of BUILT_IN) {
      show(copy.options);
      cleanup();
    }
    show({ ...DEFAULTS, sites: [{ id: 'a', address: 'https://a.example/', name: 'A' }] });
    expect(screen.getByRole('link', { name: 'A' })).toBeInTheDocument();
    expect(fake.calls).toEqual([]);
  });

  it('keep options exactly as before: no source appears unless a folder was picked', () => {
    expect('source' in readOptions(DEFAULTS)).toBe(false);
    expect('source' in readOptions({ ...DEFAULTS, source: { kind: 'bookmarks', folderId: '' } })).toBe(false);
    expect('source' in readOptions({ ...DEFAULTS, source: { kind: 'other', folderId: '1' } })).toBe(false);
    expect(readOptions({ ...DEFAULTS, source: { kind: 'bookmarks', folderId: '7' } }).source).toEqual({
      kind: 'bookmarks',
      folderId: '7',
      folderName: '',
    });
    for (const copy of BUILT_IN) expect(copy.options.source).toBeUndefined();
  });
});

describe('the source option', () => {
  const FOLDERS = [
    { id: '1', title: 'Bookmarks bar', path: ['Bookmarks bar'], count: 3 },
    { id: '12', title: 'News', path: ['Bookmarks bar', 'News'], count: 2 },
  ];

  function Harness({ initial, locked = false }: { initial: FavoritesOptions; locked?: boolean }) {
    const [value, setValue] = useState(initial);
    return (
      <TooltipProvider>
        <OptionsPart value={value} locked={locked} openKeys={[]} language="en" t={t} onChange={setValue} />
        <output data-testid="value">{JSON.stringify(value)}</output>
      </TooltipProvider>
    );
  }
  const current = () => JSON.parse(screen.getByTestId('value').textContent ?? '{}') as FavoritesOptions;

  it("picks a folder from the extension's list and keeps the strip read-only", async () => {
    fake.bridge.folders = async () => ok(FOLDERS);
    render(<Harness initial={{ ...DEFAULTS, nameKey: undefined, name: 'Mine', sites: FROM_FOLDER.sites }} />);
    expect(screen.getByRole('textbox', { name: en['card.favorites.options.add'] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: en['card.favorites.options.source.bookmarks'] }));
    // choosing "a bookmark folder" alone changes nothing until a folder is picked
    expect(current().source).toBeUndefined();

    fireEvent.keyDown(await screen.findByRole('combobox', { name: en['card.favorites.options.bookmarks.folder'] }), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'Bookmarks bar / News' }));
    expect(current().source).toEqual({ kind: 'bookmarks', folderId: '12', folderName: 'News' });
    expect(screen.queryByRole('textbox', { name: en['card.favorites.options.add'] })).toBeNull();
    expect(screen.getByText(en['card.favorites.options.bookmarks.readonly'])).toBeInTheDocument();

    // back to "by hand": the source goes and the sites added by hand are still there
    fireEvent.click(screen.getByRole('radio', { name: en['card.favorites.options.source.hand'] }));
    expect(current().source).toBeUndefined();
    expect(current().sites).toEqual(FROM_FOLDER.sites);
    expect(screen.getByRole('textbox', { name: en['card.favorites.options.add'] })).toBeInTheDocument();
  });

  it('shows the install notice in the options when there is no extension', async () => {
    fake.bridge.hello = async () => ({ ok: false, reason: 'no-extension' });
    render(<Harness initial={FROM_FOLDER} />);
    expect(await screen.findByText(en['card.favorites.bookmarks.none.title'])).toBeInTheDocument();
  });

  it('is not offered on a locked strip', () => {
    render(<Harness initial={BUILT_IN[0]?.options ?? DEFAULTS} locked />);
    expect(screen.queryByRole('radio', { name: en['card.favorites.options.source.bookmarks'] })).toBeNull();
    expect(fake.calls).toEqual([]);
  });

  it('takes a bridge of its own, for a part used on its own', async () => {
    const bridge: ExtensionBridge = {
      hello: async () => ok({ extensionVersion: '1', browser: 'firefox' as const }),
      permission: async () => ok('granted' as const),
      requestPermission: async () => ok(true as const),
      folders: async () => ok(FOLDERS),
      list: async () => ok({ folder: { id: '1', title: 'Bookmarks bar' }, bookmarks: [] }),
    };
    render(<SourcePicker value={{ kind: 'bookmarks', folderId: '12', folderName: 'News' }} onChange={() => {}} t={t} bridge={bridge} />);
    expect(await screen.findByRole('combobox', { name: en['card.favorites.options.bookmarks.folder'] })).toHaveTextContent('News');
  });
});

describe('the words', () => {
  it('have the same keys in English and Arabic', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });
});
