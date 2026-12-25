import { TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace } from '../../platform/cards/CardFace';
import type { CardBox } from '../../platform/cards/types';
import { deviceStore } from '../../platform/store/appDeviceStore';
import { DIALOG_VIEW_KEY, DIALOG_VIEW_VERSION } from './AllDialog';
import { autoFit, capacity, capacityIn, linesTaken, linesThatFit, measuredSites, sitesThatFit, tileGrid, visibleSites } from './capacity';
import { card } from './card';
import { favoritesMenu } from './menu';
import { OptionsPart } from './OptionsPart';
import { BUILT_IN, DEFAULTS, type FavoriteSite, type FavoritesOptions, orderedSites, readOptions, upgradeOptions } from './options';
import { AllButton, SiteButton } from './SiteButton';
import { iconSrc, normalizeAddress, safeHref, sameAddress, siteName } from './siteInfo';
import { STRIPS } from './sites';
import ar from './words/ar.json';
import en from './words/en.json';

// A plain function, not vi.fn: the mock's own result tracking leaves a rejected lookup unhandled.
const pageInfo = vi.hoisted(() => ({
  next: async (_address: string): Promise<{ name?: string; icon?: string } | null> => null,
  calls: 0,
}));
vi.mock('./siteInfo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./siteInfo')>();
  return {
    ...actual,
    fetchPageInfo: (address: string) => {
      pageInfo.calls += 1;
      return pageInfo.next(address);
    },
  };
});

const words = en as Record<string, string>;
const t = (key: string) => words[key] ?? key;

function boxFor(id: string, options: FavoritesOptions, w = 12, h = 1): CardBox {
  return { w, h, size: `${w}x${h}`, language: 'en', t, id, options };
}

function builtIn(strip: 'ai' | 'social' | 'study'): FavoritesOptions {
  const found = BUILT_IN.find((copy) => copy.id === `favorites-${strip}`);
  if (!found) throw new Error(`no built-in strip ${strip}`);
  return found.options;
}

function show(options: FavoritesOptions, w = 12, h = 1) {
  render(<TooltipProvider>{card.render(boxFor('favorites-test', options, w, h))}</TooltipProvider>);
}

function site(n: number): FavoritesOptions['sites'][number] {
  return { id: `s${n}`, address: `https://site${n}.example.com`, name: `Site ${n}` };
}

afterEach(cleanup);

/** A lazy card face is fetched on its first draw and is ready at once after that: draw it once so the tests below read it straight away. */
beforeAll(async () => {
  show(DEFAULTS);
  await waitFor(() => expect(document.body.querySelector('[class*="skeletons-bg"]')).toBeNull());
  cleanup();
});

beforeEach(() => {
  pageInfo.calls = 0;
  pageInfo.next = async () => null;
});

describe('the card', () => {
  it('is free-size, allows copies, and has three locked built-in strips with only the name label open', () => {
    expect(card.sizes).toEqual([]);
    expect(card.freeResize).toEqual({ minW: 2, maxW: 20, minH: 1, maxH: 6 });
    expect(card.copies?.builtIn?.map((copy) => copy.id)).toEqual(['favorites-ai', 'favorites-social', 'favorites-study']);
    for (const copy of BUILT_IN) expect(copy.locked).toBe(true);
    expect(card.copies?.openKeys).toEqual(['showName', 'showSiteNames', 'iconSize', 'align', 'order']);
    expect(card.options?.defaults).toEqual(DEFAULTS);
  });

  it('ships today sites in the built-in strips, each with a shipped icon and no letter mark', () => {
    expect(builtIn('ai').sites).toHaveLength(STRIPS.ai.length);
    expect(builtIn('social').sites).toHaveLength(STRIPS.social.length);
    expect(builtIn('study').sites).toHaveLength(STRIPS.study.length);
    for (const options of BUILT_IN.map((copy) => copy.options)) {
      for (const entry of options.sites) expect(iconSrc(entry)).toMatch(/^\/favicons\/.+\.(ico|png|webp|svg)$/);
    }
  });
});

describe('a strip', () => {
  it('shows its name and every site as a link when they fit', () => {
    show({ ...builtIn('ai'), showSiteNames: false });
    expect(screen.getByText('AI')).toBeInTheDocument();
    for (const entry of STRIPS.ai) {
      expect(screen.getByRole('link', { name: t(`card.favorites.site.${entry.slug}`) })).toHaveAttribute('href', new URL(entry.url).href);
    }
    expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
  });

  it('draws favicons as images or skeletons, never a letter', () => {
    show({ ...builtIn('ai'), showSiteNames: false });
    const link = screen.getByRole('link', { name: 'ChatGPT' });
    expect(link.textContent).toBe('');
  });

  it('shows the All n button and opens the full list when sites do not fit', () => {
    const options = {
      ...DEFAULTS,
      nameKey: undefined,
      name: 'Many',
      iconSize: 'md' as const,
      showSiteNames: false,
      sites: Array.from({ length: 12 }, (_, i) => site(i)),
    };
    show(options, 4, 1);
    const shown = visibleSites(12, 4, 1, true, false, 'md');
    expect(shown).toBeLessThan(12);
    expect(screen.getAllByRole('link')).toHaveLength(shown);
    fireEvent.click(screen.getByRole('button', { name: /^All\s*12$/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('link')).toHaveLength(12);
  });

  it('opens the All n dialog right-to-left in Arabic', () => {
    const options = {
      ...DEFAULTS,
      nameKey: undefined,
      name: 'Many',
      showSiteNames: false,
      sites: Array.from({ length: 12 }, (_, i) => site(i)),
    };
    render(<TooltipProvider>{card.render({ ...boxFor('favorites-test', options, 4, 1), language: 'ar' })}</TooltipProvider>);
    fireEvent.click(screen.getByRole('button', { name: /12/ }));
    expect(screen.getByRole('dialog').getAttribute('dir')).toBe('rtl');
  });

  it('names a stored site without a name by its host', () => {
    expect(siteName({ id: 'x', address: 'https://www.example.com/a' } as FavoritesOptions['sites'][number], t)).toBe('example.com');
  });

  it('shows more sites when the card is bigger', () => {
    expect(capacity(12, 2, true)).toBeGreaterThan(capacity(4, 1, true));
    expect(capacity(12, 6, false)).toBeGreaterThan(capacity(12, 3, false));
  });

  it('draws the sites in the stored order', () => {
    const ai = builtIn('ai');
    const ids = ai.sites.map((entry) => entry.id);
    show({ ...ai, order: [ids[2] as string, ids[0] as string] });
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    const want = [2, 0, 1].map((n) => safeHref(ai.sites[n]?.address ?? ''));
    expect(hrefs.slice(0, 3)).toEqual(want);
  });

  it('turning the name off hides only the label', () => {
    show({ ...builtIn('social'), showName: false, showSiteNames: false });
    expect(screen.queryByText('Social')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(STRIPS.social.length);
  });

  it('names sites under their icons while "show the site names" is on, at any height', () => {
    show(builtIn('ai'), 12, 3);
    expect(screen.getByText('ChatGPT')).toBeInTheDocument();
  });

  it('closes an icon tooltip when the right-click menu opens and keeps it shut until the pointer leaves', async () => {
    show({ ...builtIn('ai'), showSiteNames: false }, 12, 3);
    const link = screen.getByRole('link', { name: 'ChatGPT' });
    fireEvent.focus(link);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('ChatGPT');
    fireEvent.contextMenu(link);
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
    fireEvent.pointerMove(link);
    fireEvent.focus(link);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerLeave(link);
    fireEvent.blur(link);
    fireEvent.focus(link);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('ChatGPT');
  });

  it('shows the icons alone when "show the site names" is off', () => {
    show({ ...builtIn('ai'), showSiteNames: false }, 12, 3);
    expect(screen.queryByText('ChatGPT')).toBeNull();
    expect(screen.getByRole('link', { name: 'ChatGPT' })).toBeInTheDocument();
  });

  it('shows an empty message for a strip without sites', () => {
    show({ ...DEFAULTS, nameKey: undefined, name: 'Mine' });
    expect(screen.getByText('No sites yet')).toBeInTheDocument();
  });

  it('survives broken stored options', () => {
    expect(readOptions('nonsense')).toEqual(DEFAULTS);
    expect(readOptions({ sites: 3 }).sites).toEqual([]);
  });
});

describe('the surface', () => {
  function frameFor(surface?: Pick<CardBox, 'surface' | 'surfaceColor'>, sites = builtIn('ai').sites) {
    render(<TooltipProvider>{card.render({ ...boxFor('favorites-ai', { ...builtIn('ai'), sites }), ...surface })}</TooltipProvider>);
    const frame = screen.getByRole('navigation');
    const links = within(frame).getAllByRole('link');
    return { frame, links, card: frame.closest<HTMLElement>('[data-part="card"]') };
  }
  const many = Array.from({ length: 30 }, (_, i) => site(i));
  const allButton = () => screen.getByRole('button', { name: /^All/ });

  it('draws its own design, so Default is not the platform card', () => {
    expect(card.face).toBe('none');
  });

  it('draws the All count as text-primary on a bg-primary-foreground pill, readable on the button fill', () => {
    frameFor(undefined, many);
    const count = allButton().querySelector('span.bg-primary-foreground');
    expect(count).not.toBeNull();
    expect(count).toHaveClass('text-primary');
  });

  it.each([undefined, 'default'] as const)('Default (%s) draws each site as a Fenix button, with no tray or card', (surface) => {
    const { frame, links, card: under } = frameFor(surface ? { surface } : undefined, many);
    expect(frame.dataset.surface).toBe('buttons');
    for (const link of links) {
      expect(link.getAttribute('data-slot')).toBe('button');
      expect(link.querySelector('[data-part="tile"]')).not.toBeNull();
    }
    expect(allButton().querySelector('[data-part="tile"], svg')).toBeNull();
    expect(allButton().getAttribute('data-slot')).toBe('button');
    expect(frame.className).not.toMatch(/\bbg-|\bring-1\b|\bshadow-|\brounded-/);
    expect(frame.style.backgroundColor).toBe('');
    expect(frame.querySelector('[data-part="marker"]')).toBeNull();
    expect(under).toBeNull();
  });

  it.each([
    ['sm', 'h-7', 'w-7', 'size-5'],
    ['md', 'h-9', 'w-9', 'size-6'],
    ['lg', 'h-11', 'w-11', 'size-8'],
  ] as const)('a %s site button is as tall as its icon needs, and square without the name', (iconSize, height, width, tile) => {
    for (const showSiteNames of [true, false]) {
      render(<TooltipProvider>{card.render(boxFor('favorites-ai', { ...builtIn('ai'), iconSize, showSiteNames }))}</TooltipProvider>);
      const [link] = within(screen.getByRole('navigation')).getAllByRole('link');
      if (!link) throw new Error('no site link');
      expect(link.className.split(' ')).toContain(height);
      expect(link.className.split(' ').includes(width)).toBe(!showSiteNames);
      expect(link.querySelector('[data-part="tile"]')?.className.split(' ')).toContain(tile);
      cleanup();
    }
  });

  it.each(['solid', 'transparent', 'color'] as const)(
    '%s draws the same Fenix buttons as Default, carrying the own height and tile of the strip',
    (surface) => {
      const { links } = frameFor({ surface, surfaceColor: 'rgb(var(--palette-rose-soft))' }, many);
      for (const button of [...links, allButton()]) {
        expect(button.getAttribute('data-slot')).toBe('button');
        expect(button.hasAttribute('data-look')).toBe(false);
        expect(button.className.split(' ')).toContain('gap-2');
      }
      for (const link of links) expect(link.querySelector('[data-part="tile"]')).not.toBeNull();
    },
  );

  it('Solid draws nothing of its own: the platform card is under the buttons', () => {
    const { frame, card: under } = frameFor({ surface: 'solid' }, many);
    expect(frame.dataset.surface).toBe('card');
    expect(frame.className).not.toMatch(/\bbg-|\bring-1\b|\bshadow-|\brounded-/);
    expect(under).toBeNull();
  });

  it('Solid is drawn on the platform Fenix Card', () => {
    const { container } = render(
      <CardFace face={card.face} padding={card.facePadding} surface="solid">
        <span />
      </CardFace>,
    );
    expect(container.querySelector('[data-slot="card"]')).not.toBeNull();
  });

  it('Transparent draws no card, fill, edge or shadow', () => {
    const { frame, card: under } = frameFor({ surface: 'transparent' }, many);
    expect(frame.dataset.surface).toBe('none');
    expect(frame.className).not.toMatch(/\bbg-|\bring-1\b|\bshadow-/);
    expect(frame.style.backgroundColor).toBe('');
    expect(under).toBeNull();
  });

  it('Default sits on the backdrop plate and Transparent on nothing', () => {
    const plateUnder = (surface: 'default' | 'transparent') => {
      const { container, unmount } = render(
        <TooltipProvider>
          <CardFace face={card.face} padding={card.facePadding} textOnPage={card.textOnPage} surface={surface}>
            {card.render({ ...boxFor('favorites-ai', builtIn('ai')), surface })}
          </CardFace>
        </TooltipProvider>,
      );
      const found = container.querySelector('[data-backdrop-plate]') !== null;
      unmount();
      return found;
    };
    expect(plateUnder('default')).toBe(true);
    expect(plateUnder('transparent')).toBe(false);
  });

  it('Colour draws the buttons on a Fenix Card filled with the picked colour', () => {
    const surfaceColor = 'rgb(var(--palette-rose-soft))';
    const { frame, card: under } = frameFor({ surface: 'color', surfaceColor });
    expect(frame.dataset.surface).toBe('colour');
    expect(under).not.toBeNull();
    expect(under?.outerHTML).toContain('--palette-rose-soft');
  });
});

describe('addresses', () => {
  it('adds https and rejects what is not a site', () => {
    expect(normalizeAddress('example.com')).toBe('https://example.com/');
    expect(normalizeAddress(' http://a.org/x ')).toBe('http://a.org/x');
    expect(normalizeAddress('javascript:alert(1)')).toBeNull();
    expect(normalizeAddress('nodot')).toBeNull();
    expect(normalizeAddress('')).toBeNull();
  });

  it('draws the visitor icon over the found one, and reloads an outside icon after a refresh', () => {
    const base = { id: 'a', address: 'https://example.com/', name: '', icon: 'https://example.com/favicon.ico' };
    expect(iconSrc(base)).toBe('https://example.com/favicon.ico');
    expect(iconSrc({ ...base, customIcon: 'https://cdn.example.com/i.png' })).toBe('https://cdn.example.com/i.png');
    expect(iconSrc({ ...base, customIcon: 'javascript:1' })).toBe('https://example.com/favicon.ico');
    expect(iconSrc({ ...base, refreshed: 5 })).toBe('https://example.com/favicon.ico?r=5');
    expect(iconSrc({ ...base, customIcon: '//other-host/x.png' })).toBe('https://example.com/favicon.ico');
    expect(iconSrc({ ...base, customIcon: '/favicons/a.png' })).toBe('/favicons/a.png');
    expect(iconSrc({ ...base, customIcon: '/elsewhere/a.png' })).toBe('https://example.com/favicon.ico');
    expect(iconSrc({ id: 'b', address: 'https://example.com/', name: '' })).toBe('https://example.com/favicon.ico');
  });
});

function Harness({
  initial,
  locked = false,
  onValue,
  openKeys,
}: {
  initial: FavoritesOptions;
  locked?: boolean;
  onValue?: (v: FavoritesOptions) => void;
  openKeys?: string[];
}) {
  const [value, setValue] = useState(initial);
  return (
    <TooltipProvider>
      <OptionsPart
        value={value}
        locked={locked}
        openKeys={openKeys ?? (locked ? ['showName', 'showSiteNames', 'iconSize'] : [])}
        language="en"
        t={t}
        onChange={(next) => {
          setValue(next);
          onValue?.(next);
        }}
      />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </TooltipProvider>
  );
}

const current = () => JSON.parse(screen.getByTestId('value').textContent ?? '{}') as FavoritesOptions;

describe('the options part', () => {
  it('on a locked strip offers the name switch and nothing else', () => {
    render(<Harness initial={builtIn('ai')} locked />);
    expect(screen.getByRole('switch', { name: 'Show the name' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Show the name' }));
    expect(current().showName).toBe(false);
    expect(current().sites).toHaveLength(STRIPS.ai.length);
  });

  it('adds a site by address: its icon is the site favicon and its name the domain', async () => {
    render(<Harness initial={{ ...DEFAULTS, nameKey: undefined, name: 'Mine' }} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a site' }), { target: { value: 'www.example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(current().sites).toHaveLength(1));
    const added = current().sites[0];
    expect(added?.address).toBe('https://www.example.com/');
    expect(added?.icon).toBe('https://www.example.com/favicon.ico');
    expect(screen.getByRole('textbox', { name: 'Site name' })).toHaveValue('example.com');
  });

  it('refuses an address that is not a site', () => {
    render(<Harness initial={{ ...DEFAULTS, nameKey: undefined, name: 'Mine' }} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a site' }), { target: { value: 'nonsense' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Enter a site address, like example.com.')).toBeInTheDocument();
    expect(current().sites).toHaveLength(0);
  });

  it('lets a name and an icon be overridden, and a refresh keeps the typed name', async () => {
    const start = { ...DEFAULTS, nameKey: undefined, name: 'Mine', sites: [{ id: 'a', address: 'https://example.com/', name: '' }] };
    render(<Harness initial={start} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Site name' }), { target: { value: 'My site' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Icon address (optional)' }), {
      target: { value: 'https://cdn.example.com/i.png' },
    });
    expect(current().sites[0]?.customIcon).toBeUndefined();
    fireEvent.blur(screen.getByRole('textbox', { name: 'Icon address (optional)' }));
    expect(current().sites[0]).toMatchObject({ name: 'My site', nameSet: true, customIcon: 'https://cdn.example.com/i.png' });
    fireEvent.click(screen.getByRole('button', { name: /^Refresh the icon and name/ }));
    await waitFor(() => expect(current().sites[0]?.refreshed).toBeGreaterThan(0));
    expect(current().sites[0]?.name).toBe('My site');
  });

  it('removes a site', () => {
    const start = { ...DEFAULTS, nameKey: undefined, name: 'Mine', sites: [site(1), site(2)] };
    render(<Harness initial={start} />);
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove/ })[0] as HTMLElement);
    expect(current().sites.map((entry) => entry.id)).toEqual(['s2']);
  });

  it('renames the strip, dropping the built-in name key', () => {
    render(<Harness initial={{ ...builtIn('study') }} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'School' } });
    expect(current()).toMatchObject({ name: 'School' });
    expect(current().nameKey).toBeUndefined();
  });

  it('reorders sites with the keyboard', () => {
    const start = { ...DEFAULTS, nameKey: undefined, name: 'Mine', sites: [site(1), site(2), site(3)] };
    render(<Harness initial={start} />);
    const first = screen.getAllByRole('listitem')[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: ' ' });
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    fireEvent.keyDown(first, { key: ' ' });
    expect(current().order).toEqual(['s2', 's1', 's3']);
  });

  it('lets a locked strip reorder its sites but not add or remove', () => {
    const ai = builtIn('ai');
    render(<Harness initial={ai} locked openKeys={['showName', 'order']} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
    const first = screen.getAllByRole('listitem')[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: ' ' });
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    fireEvent.keyDown(first, { key: ' ' });
    const ids = ai.sites.map((entry) => entry.id);
    expect(current().order.slice(0, 2)).toEqual([ids[1], ids[0]]);
    expect(current().sites).toEqual(ai.sites);
  });

  it('does not let a locked strip reorder when order is not open', () => {
    render(<Harness initial={builtIn('ai')} locked openKeys={['showName']} />);
    const first = screen.getAllByRole('listitem')[0] as HTMLElement;
    expect(first).toHaveAttribute('aria-disabled', 'true');
  });

  it('orders the sites by the stored order, the rest after, unknown ids skipped', () => {
    const sites = [site(1), site(2), site(3)];
    expect(orderedSites({ sites, order: ['s3', 'gone', 's1'] }).map((entry) => entry.id)).toEqual(['s3', 's1', 's2']);
    expect(orderedSites({ sites, order: [] }).map((entry) => entry.id)).toEqual(['s1', 's2', 's3']);
    expect(upgradeOptions({ name: 'Mine', sites }).order).toEqual([]);
  });
});

describe('the options part under races and edits', () => {
  const mine = { ...DEFAULTS, nameKey: undefined, name: 'Mine' };

  it('adds one site when submitted twice while the page lookup is pending', async () => {
    let finish: (info: null) => void = () => {};
    pageInfo.next = () => new Promise((resolve) => (finish = resolve));
    render(<Harness initial={mine} />);
    const input = screen.getByRole('textbox', { name: 'Add a site' });
    fireEvent.change(input, { target: { value: 'example.com' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    finish(null);
    await waitFor(() => expect(current().sites).toHaveLength(1));
    expect(pageInfo.calls).toBe(1);
  });

  it('still adds the site, named by its domain, when the page lookup fails', async () => {
    pageInfo.next = async () => {
      throw new Error('down');
    };
    render(<Harness initial={mine} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a site' }), { target: { value: 'example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(current().sites).toHaveLength(1));
    expect(screen.getByRole('textbox', { name: 'Site name' })).toHaveValue('example.com');
  });

  it('keeps edits made while a refresh was running', async () => {
    let finish: (info: { name: string }) => void = () => {};
    const start = { ...mine, sites: [{ id: 'a', address: 'https://example.com/', name: '' }] };
    pageInfo.next = () => new Promise((resolve) => (finish = resolve));
    render(<Harness initial={start} />);
    fireEvent.click(screen.getByRole('button', { name: /^Refresh the icon and name/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Site name' }), { target: { value: 'Mine now' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Renamed' } });
    finish({ name: 'From the page' });
    await waitFor(() => expect(current().sites[0]?.refreshed).toBeGreaterThan(0));
    expect(current().sites[0]?.name).toBe('Mine now');
    expect(current().name).toBe('Renamed');
  });

  it('lets the site name be emptied while editing and falls back to the domain on blur', () => {
    const start = { ...mine, sites: [{ id: 'a', address: 'https://example.com/', name: 'Custom', nameSet: true }] };
    render(<Harness initial={start} />);
    const input = screen.getByRole('textbox', { name: 'Site name' });
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue('');
    fireEvent.blur(input);
    expect(input).toHaveValue('example.com');
  });

  it('saves the icon address only for a valid one, on Enter or blur', () => {
    const start = { ...mine, sites: [{ id: 'a', address: 'https://example.com/', name: '' }] };
    render(<Harness initial={start} />);
    const input = screen.getByRole('textbox', { name: 'Icon address (optional)' });
    fireEvent.change(input, { target: { value: 'https://e' } });
    expect(current().sites[0]?.customIcon).toBeUndefined();
    fireEvent.change(input, { target: { value: '//other-host/x.png' } });
    fireEvent.blur(input);
    expect(current().sites[0]?.customIcon).toBeUndefined();
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: 'https://cdn.example.com/i.png' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(current().sites[0]?.customIcon).toBe('https://cdn.example.com/i.png');
  });
});

describe('capacity from a measured size', () => {
  it('counts the slots a measured area holds and keeps one for the All n button', () => {
    // small icons: 28 px buttons with a 4 px gap; a labelled site adds its name beside the icon
    expect(capacityIn({ width: 160, height: 40 }, false, false)).toBe(5);
    expect(capacityIn({ width: 56, height: 40 }, false, false)).toBe(1);
    expect(capacityIn({ width: 160, height: 40 }, false, true)).toBe(3);
    expect(capacityIn({ width: 160, height: 160 }, true, false)).toBe(5);
    expect(capacityIn({ width: 160, height: 40 }, false, false, 'lg')).toBe(3);
    expect(sitesThatFit(10, 3)).toBe(2);
    expect(sitesThatFit(3, 3)).toBe(3);
  });

  describe('in a strip, by its real layout', () => {
    const originalObserver = globalThis.ResizeObserver;
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    const observers: ResizeObserverCallback[] = [];
    // the fake layout: the container is `width` by `height`; a site is 32 by 32 and the All button 50 wide
    const layout = { width: 200, height: 32 };

    beforeEach(() => {
      observers.length = 0;
      globalThis.ResizeObserver = class {
        constructor(private callback: ResizeObserverCallback) {}
        observe(target: Element) {
          observers.push(this.callback);
          this.callback(
            [{ target, contentRect: { width: layout.width, height: layout.height } } as ResizeObserverEntry],
            this as unknown as ResizeObserver,
          );
        }
        unobserve() {}
        disconnect() {}
      };
      HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
        if (this.classList.contains('flex-wrap')) return rect(layout.width, layout.height);
        return rect(this.tagName === 'BUTTON' ? 50 : 32, 32);
      };
    });
    afterEach(() => {
      globalThis.ResizeObserver = originalObserver;
      HTMLElement.prototype.getBoundingClientRect = originalRect;
    });

    function rect(width: number, height: number): DOMRect {
      return { top: 0, bottom: height, left: 0, right: width, width, height, x: 0, y: 0, toJSON: () => ({}) };
    }

    function many(count: number): FavoritesOptions {
      return {
        ...DEFAULTS,
        nameKey: undefined,
        name: 'Many',
        showName: false,
        showSiteNames: false,
        sites: Array.from({ length: count }, (_, i) => site(i)),
      };
    }

    it('shows every site and no All button when they all fit', () => {
      layout.width = 200;
      layout.height = 32;
      show(many(6), 6, 1);
      expect(screen.getAllByRole('link')).toHaveLength(6);
      expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
    });

    it('shows the sites that fit completely with the All button on the one line the height holds', () => {
      layout.width = 200;
      layout.height = 32;
      show(many(8), 6, 1);
      expect(screen.getAllByRole('link')).toHaveLength(4);
      expect(screen.getByRole('button', { name: /^All\s*8$/ })).toBeInTheDocument();
    });

    it('uses a second line when the height holds one', () => {
      layout.width = 200;
      layout.height = 64;
      show(many(14), 6, 2);
      expect(screen.getAllByRole('link')).toHaveLength(10);
      expect(screen.getByRole('button', { name: /^All\s*14$/ })).toBeInTheDocument();
    });

    it('measures again when the container is resized', () => {
      layout.width = 200;
      layout.height = 32;
      show(many(10), 6, 1);
      expect(screen.getAllByRole('link')).toHaveLength(4);
      layout.width = 300;
      const flow = document.querySelector('.flex-wrap') as HTMLElement;
      act(() => {
        for (const callback of observers) {
          callback([{ target: flow, contentRect: { width: 300, height: 32 } } as unknown as ResizeObserverEntry], {} as ResizeObserver);
        }
      });
      expect(screen.getAllByRole('link')).toHaveLength(7);
      expect(screen.getByRole('button', { name: /^All\s*10$/ })).toBeInTheDocument();
    });

    it('measures again when the sites change', () => {
      layout.width = 200;
      layout.height = 32;
      const view = render(<TooltipProvider>{card.render(boxFor('favorites-test', many(8), 6, 1))}</TooltipProvider>);
      expect(screen.getAllByRole('link')).toHaveLength(4);
      view.rerender(<TooltipProvider>{card.render(boxFor('favorites-test', many(3), 6, 1))}</TooltipProvider>);
      expect(screen.getAllByRole('link')).toHaveLength(3);
      expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
    });

    it('lays the lines out by the alignment, the All button last', () => {
      layout.width = 200;
      layout.height = 32;
      for (const [align, className] of [
        ['center', 'justify-center'],
        ['start', 'justify-start'],
        ['end', 'justify-end'],
      ] as const) {
        const view = render(<TooltipProvider>{card.render(boxFor('favorites-test', { ...many(8), align }, 6, 1))}</TooltipProvider>);
        const flow = view.container.querySelector('.flex-wrap') as HTMLElement;
        expect(flow).toHaveClass(className);
        expect(flow.lastElementChild).toBe(screen.getByRole('button', { name: /^All\s*8$/ }));
        view.unmount();
      }
    });

    /**
     * A fake that lays the flow out as flex-wrap does: each item takes the line its width reaches, 32 px high with a
     * 4 px gap. `measured` is the width an item reports; `drawn` is the width it is laid out with, so the two can differ
     * as they do in a browser when the web font arrives after the measure.
     */
    function flowing(widths: { measured: () => number; drawn: () => number }) {
      HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
        if (this.classList.contains('flex-wrap')) return rect(layout.width, layout.height);
        const own = (item: Element, drawn: boolean) => (item.tagName === 'BUTTON' ? 50 : drawn ? widths.drawn() : widths.measured());
        const parent = this.parentElement;
        if (!parent?.classList.contains('flex-wrap')) return rect(own(this, false), 32);
        let line = 0;
        let used = 0;
        for (const item of Array.from(parent.children)) {
          const width = own(item, true);
          if (used > 0 && used + 4 + width > layout.width) {
            line += 1;
            used = width;
          } else used = used > 0 ? used + 4 + width : width;
          if (item === this) break;
        }
        const top = line * 36;
        return { ...rect(own(this, false), 32), top, bottom: top + 32, y: top };
      };
    }

    it('measures again when the web font arrives and the sites grow wider', () => {
      layout.width = 200;
      layout.height = 32;
      let width = 32;
      flowing({ measured: () => width, drawn: () => width });
      const fonts = Object.assign(new EventTarget(), { ready: new Promise<void>(() => {}) });
      Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
      try {
        show(many(8), 6, 1);
        expect(screen.getAllByRole('link')).toHaveLength(4);
        // the container keeps its size, so only the fonts event says the widths changed
        width = 44;
        act(() => {
          fonts.dispatchEvent(new Event('loadingdone'));
        });
        expect(screen.getAllByRole('link')).toHaveLength(3);
        expect(screen.getByRole('button', { name: /^All\s*8$/ })).toBeInTheDocument();
      } finally {
        Reflect.deleteProperty(document, 'fonts');
      }
    });

    it('moves sites behind the All button while the drawn result wraps past the lines that fit', () => {
      layout.width = 200;
      layout.height = 32;
      // measured narrower than drawn: four sites seem to fit with the button, but drawn the button wraps to a second line
      flowing({ measured: () => 32, drawn: () => 44 });
      const view = render(<TooltipProvider>{card.render(boxFor('favorites-test', many(8), 6, 1))}</TooltipProvider>);
      expect(screen.getAllByRole('link')).toHaveLength(3);
      const flow = view.container.querySelector('.flex-wrap') as HTMLElement;
      expect(flow.dataset.fit).toBe('done');
      expect(flow.lastElementChild).toBe(screen.getByRole('button', { name: /^All\s*8$/ }));
    });

    it('draws a smaller layout, name first, while the strip still does not fit its box with no site left', () => {
      layout.height = 32;
      // everything in one line, left to right, as the fake box lays it out: a line that passes the box's right edge is a broken strip
      HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
        if (this.classList.contains('flex-wrap')) return rect(layout.width, layout.height);
        const parent = this.parentElement;
        if (!parent?.classList.contains('flex-wrap')) return rect(32, 32);
        let left = 0;
        for (const item of Array.from(parent.children)) {
          const width = item.tagName === 'BUTTON' ? 50 : 32;
          if (item === this) return { ...rect(width, 32), left, right: left + width, x: left };
          left += width + 4;
        }
        return rect(32, 32);
      };
      const named = { ...many(8), name: 'Many', showName: true };
      // the name (32) and the All button (50) need 86 px
      layout.width = 100;
      const wide = render(<TooltipProvider>{card.render(boxFor('favorites-test', named, 2, 1))}</TooltipProvider>);
      expect(wide.container.querySelector('nav')?.dataset.level).toBe('0');
      expect(screen.getByText('Many')).toBeInTheDocument();
      wide.unmount();
      layout.width = 60;
      const narrow = render(<TooltipProvider>{card.render(boxFor('favorites-test', named, 2, 1))}</TooltipProvider>);
      expect(narrow.container.querySelector('nav')?.dataset.level).toBe('1');
      expect(screen.queryByText('Many')).toBeNull();
      expect(screen.getByRole('button', { name: /^All\s*8$/ })).toBeInTheDocument();
      narrow.unmount();
      // not even the All button fits: it shrinks to its count, and the label stays its name
      layout.width = 40;
      const tiny = render(<TooltipProvider>{card.render(boxFor('favorites-test', named, 2, 1))}</TooltipProvider>);
      expect(tiny.container.querySelector('nav')?.dataset.level).toBe('3');
      expect(screen.getByRole('button', { name: /^All\s*8$/ })).toHaveTextContent(/^8$/);
    });

    it('falls back to the estimate where the container has no layout', () => {
      layout.width = 200;
      layout.height = 0;
      show(many(12), 4, 1);
      expect(screen.getAllByRole('link')).toHaveLength(visibleSites(12, 4, 1, false, false, 'lg'));
    });
  });
});

describe('lines and capacity from measured sizes', () => {
  it('counts the lines the real height holds', () => {
    // small icons: a 32 px row and a 4 px gap; a 1-high card is about 76 px of content
    expect(linesThatFit(76, 32, 4)).toBe(2);
    // medium icons: a 36 px row; a 2-high card is about 140 px
    expect(linesThatFit(140, 36, 4)).toBe(3);
    expect(linesThatFit(31, 32, 4)).toBe(1);
  });

  it('flows widths into lines as a wrapping row does', () => {
    expect(linesTaken([50, 50, 50], 160, 4)).toBe(1);
    expect(linesTaken([50, 50, 50], 150, 4)).toBe(2);
    expect(linesTaken([300], 100, 4)).toBe(1);
  });

  it('shows all sites when they fit the lines, and the rest behind +N otherwise', () => {
    const base = { width: 200, height: 76, rowHeight: 32, gap: 4, heading: 0, button: 50 };
    expect(measuredSites({ ...base, sites: Array(8).fill(40) })).toBe(8);
    // 2 lines of 200: 4 sites a line (4 x 40 + 3 x 4 = 172); the second line keeps 3 sites and the button
    expect(measuredSites({ ...base, sites: Array(12).fill(40) })).toBe(7);
    // one line only: 3 sites and the button
    expect(measuredSites({ ...base, height: 32, sites: Array(12).fill(40) })).toBe(3);
    expect(measuredSites({ ...base, width: 30, height: 32, sites: Array(3).fill(40) })).toBe(0);
  });

  it('keeps the inline name on the first line', () => {
    const base = { width: 200, height: 32, rowHeight: 32, gap: 4, heading: 60, button: 50 };
    expect(measuredSites({ ...base, sites: Array(8).fill(40) })).toBe(1);
  });
});

describe('the Auto icon size', () => {
  // large buttons 44 px wide in a 36 px row, small ones 30 px in a 28 px row; the strip is 200 px wide
  const flow = (sites: number, buttonSize: 'lg' | 'sm', height: number) => {
    const big = buttonSize === 'lg';
    return {
      width: 200,
      height,
      rowHeight: big ? 36 : 28,
      gap: 4,
      heading: 0,
      button: big ? 50 : 36,
      sites: Array(sites).fill(big ? 44 : 30),
    };
  };

  it('is the default, and an upgrade keeps a size the visitor saved', () => {
    expect(DEFAULTS.iconSize).toBe('auto');
    expect(readOptions({ ...DEFAULTS, iconSize: undefined }).iconSize).toBe('auto');
    expect(readOptions({ ...DEFAULTS, iconSize: 'bogus' }).iconSize).toBe('auto');
    expect(card.options?.version).toBe(4);
    expect(upgradeOptions({ name: 'Mine', sites: [] }).iconSize).toBe('auto');
    for (const iconSize of ['sm', 'md', 'lg', 'auto'] as const) expect(upgradeOptions({ ...DEFAULTS, iconSize }).iconSize).toBe(iconSize);
  });

  it('takes large when everything fits on its one line', () => {
    expect(autoFit(flow(4, 'lg', 76), flow(4, 'sm', 76))).toEqual({ size: 'lg', shown: 4 });
  });

  it('takes small on two lines when that shows more sites', () => {
    // large: one line holds 3 sites and the button; small: two lines hold all 9 (6 and 3 fit with the lines of 200)
    const fit = autoFit(flow(9, 'lg', 76), flow(9, 'sm', 76));
    expect(fit.size).toBe('sm');
    expect(fit.shown).toBeGreaterThan(3);
  });

  it('takes large on a tie', () => {
    // both show the same number: the small lines do not hold more than the large line
    expect(autoFit(flow(2, 'lg', 76), flow(2, 'sm', 76))).toEqual({ size: 'lg', shown: 2 });
  });

  it('stays large when two lines of small buttons do not fit the height', () => {
    expect(autoFit(flow(9, 'lg', 40), flow(9, 'sm', 40)).size).toBe('lg');
    expect(autoFit(flow(9, 'lg', 40), flow(9, 'sm', 40)).shown).toBe(3);
  });

  it('drops the names for small icon-only buttons when they show more sites', () => {
    // a narrow strip: labelled sites are 90 px wide, icon-only ones 28 px
    const narrow = (width: number, siteWidth: number, rowHeight: number, button: number) => ({
      width,
      height: 76,
      rowHeight,
      gap: 4,
      heading: 0,
      button,
      sites: Array(9).fill(siteWidth),
    });
    const fit = autoFit(narrow(160, 120, 44, 70), narrow(160, 90, 28, 60), narrow(160, 28, 28, 60));
    expect(fit.size).toBe('sm');
    expect(fit.bare).toBe(true);
    expect(fit.shown).toBeGreaterThan(3);
    // a tie keeps the names
    expect(autoFit(flow(2, 'lg', 76), flow(2, 'sm', 76), flow(2, 'sm', 76))).toEqual({ size: 'lg', shown: 2 });
  });

  it('never draws more large sites than one line holds', () => {
    // 200 px holds four large sites (4 x 44 + 3 x 4 = 188), but with the 50 px button only three, and never a second line
    expect(autoFit(flow(5, 'lg', 76), { ...flow(5, 'sm', 76), rowHeight: 0 }).shown).toBe(3);
  });
});

describe('the Auto tiles in a large box', () => {
  it('lays a large box out as rows of tiles that fill it', () => {
    // 20x6 (1356 x 404 px), the name on top: two rows of four roomy tiles
    expect(tileGrid(1356, 404, true, 8)).toEqual({ columns: 4, rows: 2, scale: 'roomy' });
    // 7x5 (472 x 336 px): two rows of four regular tiles
    expect(tileGrid(472, 336, true, 8)).toEqual({ columns: 4, rows: 2, scale: 'regular' });
  });

  it('keeps the lines of buttons where two rows of tiles do not fit, every site has no tile, or the box is not measured', () => {
    // 16x2 (1084 x 132 px) holds one row only
    expect(tileGrid(1084, 132, true, 8)).toBeNull();
    // 7x5 holds 12 tiles, not 30
    expect(tileGrid(472, 336, true, 30)).toBeNull();
    expect(tileGrid(0, 0, true, 8)).toBeNull();
    expect(tileGrid(1356, 404, true, 0)).toBeNull();
  });

  it('prefers a row with an empty place to tall narrow tiles', () => {
    // 7 sites at 20x6: four and three, not seven in one row
    expect(tileGrid(1356, 404, true, 7)).toEqual({ columns: 4, rows: 2, scale: 'roomy' });
  });

  it('takes at most the columns it is given, for the step down when a name is cut', () => {
    expect(tileGrid(472, 336, true, 7, 3)).toEqual({ columns: 3, rows: 3, scale: 'regular' });
  });

  it('draws no tiles where the strip is not measured', () => {
    show(builtIn('ai'), 20, 6);
    expect(document.body.querySelector('[data-part="tiles"]')).toBeNull();
  });

  it('draws a tile as the same link button, the icon over the name in one item, so the style brackets take no line', () => {
    const first = orderedSites(builtIn('ai'))[0] as FavoriteSite;
    render(
      <TooltipProvider>
        <SiteButton site={first} t={t} labelled tileScale="regular" />
      </TooltipProvider>,
    );
    const link = screen.getByRole('link', { name: siteName(first, t) });
    expect(link.getAttribute('data-part')).toBe('site-tile');
    expect(Array.from(link.children).filter((child) => child.getAttribute('data-slot') !== 'button-touch-area')).toHaveLength(1);
    expect(link.querySelector('[data-part="site-tile-name"]')?.textContent).toBe(siteName(first, t));
  });

  it('names an icon-only tile by its label', () => {
    const first = orderedSites(builtIn('ai'))[0] as FavoriteSite;
    render(
      <TooltipProvider>
        <SiteButton site={first} t={t} labelled={false} tileScale="roomy" />
      </TooltipProvider>,
    );
    const link = screen.getByRole('link', { name: siteName(first, t) });
    expect(link.getAttribute('data-part')).toBe('site-tile');
    expect(link.querySelector('[data-part="site-tile-name"]')).toBeNull();
  });
});

describe('the alignment option', () => {
  it('defaults to center, is upgraded onto saved strips and stays open on locked ones', () => {
    expect(DEFAULTS.align).toBe('center');
    expect(readOptions({ ...DEFAULTS, align: undefined }).align).toBe('center');
    expect(readOptions({ ...DEFAULTS, align: 'end' }).align).toBe('end');
    expect(card.options?.version).toBe(4);
    const old = { name: 'Mine', showName: true, sites: [] };
    expect(card.options?.upgrade?.(old, 1)).toMatchObject({ name: 'Mine', align: 'center' });
    expect(card.copies?.openKeys).toContain('align');
  });

  it('is set from the options part', () => {
    const seen: FavoritesOptions[] = [];
    render(
      <TooltipProvider>
        <OptionsPart value={DEFAULTS} locked={false} openKeys={[]} language="en" t={t} onChange={(next) => seen.push(next)} />
      </TooltipProvider>,
    );
    expect(screen.getAllByRole('radio', { name: /^(Start|Center|End)$/ }).map((radio) => radio.getAttribute('aria-label'))).toEqual([
      'Start',
      'Center',
      'End',
    ]);
    fireEvent.click(screen.getByRole('radio', { name: 'End' }));
    expect(seen.at(-1)?.align).toBe('end');
  });
});

describe('the all-sites dialog', () => {
  function open(count = 5) {
    const options = {
      ...DEFAULTS,
      nameKey: undefined,
      name: 'Many',
      showSiteNames: false,
      sites: Array.from({ length: count }, (_, i) => site(i)),
    };
    show(options, 4, 1);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^All\\s*${count}$`) }));
    return screen.getByRole('dialog');
  }

  beforeEach(() => deviceStore.remove(DIALOG_VIEW_KEY));

  it('filters the sites by name or address as one types, with an empty state', () => {
    const dialog = open();
    const search = within(dialog).getByRole('searchbox', { name: 'Search sites' });
    fireEvent.change(search, { target: { value: 'site3' } });
    expect(within(dialog).getAllByRole('link')).toHaveLength(1);
    fireEvent.change(search, { target: { value: 'nothing-like-this' } });
    expect(within(dialog).queryAllByRole('link')).toHaveLength(0);
  });

  it('starts as cards, switches to a table with one row per site and keeps the choice', () => {
    const dialog = open();
    expect(within(dialog).queryByRole('table')).toBeNull();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Table' }));
    expect(within(dialog).getByRole('table')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('row')).toHaveLength(5 + 1);
    expect(deviceStore.read(DIALOG_VIEW_KEY, { version: DIALOG_VIEW_VERSION })).toBe('table');
    cleanup();
    expect(within(open()).getByRole('table')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Cards' }));
    expect(within(screen.getByRole('dialog')).queryByRole('table')).toBeNull();
  });
});

describe('the site count words', () => {
  const arabic = ar as Record<string, string>;
  const phrase = (n: number) => {
    const key = `card.favorites.count.${new Intl.PluralRules('ar').select(n)}`;
    return (arabic[key] ?? '').replace('{n}', String(n));
  };

  it('has an Arabic form for each plural category', () => {
    expect([1, 2, 3, 11, 100].map(phrase)).toEqual(['موقع واحد', 'موقعان', '3 مواقع', '11 موقعًا', '100 موقع']);
  });

  it('counts sites in the dialog in English', () => {
    const options = { ...DEFAULTS, nameKey: undefined, name: 'Many', sites: Array.from({ length: 12 }, (_, i) => site(i)) };
    show(options, 4, 1);
    fireEvent.click(screen.getByRole('button', { name: /^All\s*12$/ }));
    expect(within(screen.getByRole('dialog')).getByText('12 sites')).toBeInTheDocument();
  });
});

describe('the right-click menu', () => {
  it('Remove from strip drops the site from the sites and from the order', () => {
    const sites = [
      { id: 'a', address: 'https://a.example/', name: 'A' },
      { id: 'b', address: 'https://b.example/', name: 'B' },
    ];
    const options = { ...DEFAULTS, sites, order: ['b', 'a'] };
    const setOptions = vi.fn();
    const items = favoritesMenu(
      { options, t: (key: string) => key } as unknown as Parameters<typeof favoritesMenu>[0],
      { setOptions, locked: false, target: { href: 'https://b.example/' } } as unknown as Parameters<typeof favoritesMenu>[1],
    );
    const remove = items.find((item) => item.type === 'item' && item.id === 'remove-site');
    if (remove?.type !== 'item') throw new Error('no remove row');
    remove.onSelect();
    expect(setOptions).toHaveBeenCalledWith(expect.objectContaining({ sites: [sites[0]], order: ['a'] }));
  });
});

describe('the name and the All n count', () => {
  it('stands in the flow above the sites, so one rule places the name and the buttons, and follows the alignment', () => {
    for (const [align, className] of [
      ['center', 'text-center'],
      ['start', 'text-start'],
      ['end', 'text-end'],
    ] as const) {
      show({ ...builtIn('ai'), align }, 12, 3);
      const heading = screen.getByText('AI');
      expect(heading.parentElement).toHaveClass('flex-wrap');
      expect(heading.parentElement?.firstElementChild).toBe(heading);
      expect(heading).toHaveClass(className, 'w-full');
      cleanup();
    }
  });

  it("draws the count in the button's own foreground, not in a badge that takes a tone's dark text", () => {
    render(<AllButton label="All" count={7} onClick={() => {}} />);
    const button = screen.getByRole('button', { name: /^All\s*7$/ });
    expect(button.querySelector('[data-slot="badge"]')).toBeNull();
    const count = within(button).getByText('7');
    expect(count.parentElement).toHaveClass('rounded-pill', 'bg-primary-foreground');
  });

  it('shrinks to the count alone in a square button that keeps the label as its name', () => {
    render(<AllButton label="All" count={7} bare onClick={() => {}} />);
    const button = screen.getByRole('button', { name: 'All 7' });
    expect(button).toHaveTextContent(/^7$/);
    expect(button).toHaveAttribute('data-shape', 'square');
  });
});

describe('adding a site that is already in the strip', () => {
  it('treats the scheme, "www.", the host case and a trailing slash as the same address', () => {
    expect(sameAddress('https://www.Example.com/', 'http://example.com')).toBe(true);
    expect(sameAddress('https://example.com/a', 'https://example.com/b')).toBe(false);
    expect(sameAddress('https://example.com', 'https://other.com')).toBe(false);
  });

  it('keeps one entry and says so, in English and Arabic', async () => {
    const seen: FavoritesOptions[] = [];
    const existing = { id: 'e1', address: 'https://example.com/', name: 'Example', nameSet: true };
    render(
      <TooltipProvider>
        <OptionsPart
          value={{ ...DEFAULTS, sites: [existing] }}
          locked={false}
          openKeys={[]}
          language="en"
          t={t}
          onChange={(next) => seen.push(next)}
        />
      </TooltipProvider>,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Add a site' }), { target: { value: 'HTTP://WWW.Example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('This site is already in the strip.')).toBeInTheDocument();
    expect(seen).toHaveLength(0);
    expect((ar as Record<string, string>)['card.favorites.options.addressExists']).toBe('هذا الموقع موجود في الشريط.');
  });
});

describe('icon-only site buttons', () => {
  it('are square buttons, so the style draws no brackets beside the icons', () => {
    show({ ...builtIn('ai'), showSiteNames: false });
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link.getAttribute('data-shape')).toBe('square');
  });
});

describe('the name outside the strip', () => {
  it('is the one the visitor gave it, and the numbered card name while it has none', () => {
    expect(card.nameOf?.({ ...DEFAULTS, nameKey: undefined, name: 'My sites' }, 'en')).toBe('My sites');
    expect(card.nameOf?.(DEFAULTS, 'en')).toBeUndefined();
    expect(card.nameOf?.({ ...DEFAULTS, nameKey: undefined, name: '' }, 'en')).toBeUndefined();
  });
});

describe('stored options that are not well formed', () => {
  it('keeps a site whose name or icons are not text, reading the name as empty and leaving the icons out', () => {
    const read = readOptions({
      sites: [{ id: 'a', address: 'https://a.example/', name: 7, customIcon: {}, icon: 3, nameKey: 1 }, null, { id: 'b' }],
    });
    expect(read.sites).toEqual([{ id: 'a', address: 'https://a.example/', name: '' }]);
  });

  it('opens the right-click menu on options that are missing or hold odd sites', () => {
    const menu = (options: unknown) =>
      favoritesMenu(
        { options, t: (key: string) => key } as unknown as Parameters<typeof favoritesMenu>[0],
        { setOptions: vi.fn(), locked: false, target: { href: 'https://a.example/' } } as unknown as Parameters<typeof favoritesMenu>[1],
      );
    expect(menu(undefined)).toEqual([]);
    expect(
      menu({ sites: [{ id: 'a', address: 'https://a.example/', name: 3 }], order: 'x' }).some(
        (item) => item.type === 'item' && item.id === 'remove-site',
      ),
    ).toBe(true);
  });
});
