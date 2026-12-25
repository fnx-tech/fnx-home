import { describe, expect, it, vi } from 'vitest';
import { clockMenu } from '../../cards/clock/menu';
import { DEFAULT_OPTIONS as CLOCK } from '../../cards/clock/options';
import { embedMenu } from '../../cards/embed/menu';
import type { EmbedOptions } from '../../cards/embed/options';
import { favoritesMenu } from '../../cards/favorites/menu';
import { DEFAULTS as STRIP } from '../../cards/favorites/options';
import { searchMenu } from '../../cards/search/menu';
import { DEFAULT_OPTIONS as SEARCH } from '../../cards/search/options';
import { timeGapMenu } from '../../cards/time-gap/menu';
import type { TimeGapOptions } from '../../cards/time-gap/options';
import type { CardMenuBox, CardMenuTools } from '../../platform/cards/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';

const NO_CITIES: TimeGapOptions = { cities: [] };
const box = <O extends object>(options: O): CardMenuBox<O> => ({ t: (key) => key, language: 'en', options, id: 'x' });
const tools = <O extends object>(over: Partial<CardMenuTools<O>> = {}): CardMenuTools<O> => ({
  setOptions: vi.fn(),
  openOptions: vi.fn(),
  locked: false,
  send: vi.fn(),
  store: createDeviceStore(createMemoryBackend()),
  target: {},
  ...over,
});
const labels = (items: readonly { type: string; label?: string }[]) => items.map((item) => item.label);

describe("the cards' own menu rows", () => {
  it('clock: a face choice and the AM/PM switch, which change the options', () => {
    const t = tools<typeof CLOCK>();
    const [face, hour12] = clockMenu(box(CLOCK), t);
    expect(face?.type === 'sub' && face.items[0]?.type === 'radio' && face.items[0].choices.map((choice) => choice.value)).toEqual([
      'digital',
      'classic',
      'modern',
      'ring',
    ]);
    if (face?.type === 'sub' && face.items[0]?.type === 'radio') face.items[0].onSelect('ring');
    expect(t.setOptions).toHaveBeenCalledWith({ ...CLOCK, face: 'ring' });
    if (hour12?.type === 'check') hour12.onSelect(true);
    expect(t.setOptions).toHaveBeenCalledWith({ ...CLOCK, hour12: true });
  });

  it('search: the engines on offer, and a pick is stored where the card reads it', () => {
    const t = tools<typeof SEARCH>();
    const [provider] = searchMenu(box(SEARCH), t);
    expect(provider?.type === 'radio' && provider.value).toBe('google');
    if (provider?.type === 'radio') provider.onSelect('bing');
    expect(searchMenu(box(SEARCH), t)[0]).toMatchObject({ value: 'bing' });
  });

  it('favorites: Edit site and Remove from strip on a site, nothing on a locked strip or off a site', () => {
    const site = { id: 'a', address: 'https://example.org/', name: 'A' };
    const options = { ...STRIP, sites: [site] };
    const on = tools<typeof options>({ target: { href: 'https://example.org/' } });
    const rows = favoritesMenu(box(options), on);
    expect(labels(rows)).toEqual(['card.favorites.menu.edit-site', 'card.favorites.menu.remove-site']);
    if (rows[1]?.type === 'item') rows[1].onSelect();
    expect(on.setOptions).toHaveBeenCalledWith({ ...options, sites: [] });
    expect(favoritesMenu(box(options), tools<typeof options>({ locked: true, target: { href: 'https://example.org/' } }))).toEqual([]);
    expect(favoritesMenu(box(options), tools<typeof options>())).toEqual([]);
  });

  it('time-gap: Add a city opens the options sheet, and only where it can open', () => {
    const t = tools<TimeGapOptions>();
    const [add] = timeGapMenu(box(NO_CITIES), t);
    if (add?.type === 'item') add.onSelect();
    expect(t.openOptions).toHaveBeenCalled();
    expect(timeGapMenu(box(NO_CITIES), tools<TimeGapOptions>({ openOptions: undefined }))).toEqual([]);
  });

  it('embed: Reload when there is a page, and no second Open in new tab on a link', () => {
    const options: EmbedOptions = { preset: 'custom', address: 'https://example.org/', name: '' };
    expect(labels(embedMenu(box(options), tools<typeof options>()))).toEqual(['card.embed.menu.reload', 'card.embed.open-new-tab']);
    expect(labels(embedMenu(box(options), tools<typeof options>({ target: { href: options.address } })))).toEqual([
      'card.embed.menu.reload',
    ]);
    expect(embedMenu(box({ ...options, address: '' }), tools<typeof options>())).toEqual([]);
  });
});
