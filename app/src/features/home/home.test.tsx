import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { type AnchorLayout, solveAnchorLayout } from '@fenix/ui/anchor-grid';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toGridCards } from '../../platform/cards/registry';
import { type CardFolder, defineCard } from '../../platform/cards/types';
import { publishBackdrop, resetBackdrop } from '../../platform/cards/useBackdrop';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { DENSITY_KEY, DENSITY_VERSION } from '../settings/gridDensity';
import { DEFAULT_LAYOUT, GRID_VERSION, LAYOUT_KEY } from './defaultLayout';
import { HomePage } from './HomePage';

const cell = (w: number, h: number) => ({ w, h });
const SIZES: Record<string, ReturnType<typeof cell>[]> = {
  clock: [cell(3, 2), cell(6, 2), cell(6, 4)],
  weather: [cell(3, 2), cell(6, 2), cell(6, 4)],
  search: [cell(6, 1), cell(12, 1)],
  'favorites-ai': [cell(6, 1), cell(12, 1)],
  'favorites-social': [cell(6, 1), cell(12, 1)],
  'favorites-study': [cell(6, 1), cell(12, 1)],
  tools: [cell(6, 1), cell(12, 1)],
  'prayer-times': [cell(2, 1), cell(6, 1), cell(6, 2)],
  'time-gap': [],
};
// Time gap is a free-size card: 3 to 12 wide, 1 to 24 tall, starting at 3x3.
const FREE: Record<string, { minW: number; maxW: number; minH: number; maxH: number }> = {
  'time-gap': { minW: 3, maxW: 3, minH: 1, maxH: 24 },
};

const testCard = (id: string): CardFolder => ({
  folder: id,
  spec: defineCard({
    id,
    nameKey: `card.${id}.name`,
    sizes: SIZES[id] ?? [],
    ...(FREE[id] ? { freeResize: FREE[id] } : {}),
    startSize: id === 'time-gap' ? cell(3, 3) : (SIZES[id]?.[0] ?? cell(1, 1)),
    outside: [],
    render: (box) => <div data-testid={`card-${id}`}>{`${box.t(`card.${id}.name`)} ${box.size}`}</div>,
  }),
  words: { en: { [`card.${id}.name`]: `Card ${id}` }, ar: { [`card.${id}.name`]: `بطاقة ${id}` } },
});
const folders = Object.keys(SIZES).map(testCard);
const cards = toGridCards(folders, 'en');

// the column counts a phone, a tablet, a laptop and a desktop get with 64 px cells
const COLUMNS = [6, 12, 16, 20];

function page(store = createDeviceStore(createMemoryBackend()), preferred: string[] = ['en']) {
  // the first-visit step and the homepage offer would open over the page; these tests are about the page
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  return {
    store,
    ui: (
      <FenixAppProvider brand="fenix" style="soft">
        <DeviceCapabilitiesProvider>
          <TooltipProvider>
            <HomePage folders={folders} store={store} preferred={preferred} />
          </TooltipProvider>
        </DeviceCapabilitiesProvider>
      </FenixAppProvider>
    ),
  };
}

// jsdom has no layout: give the grid a laptop-wide box so it measures and places cards.
let widthSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  widthSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 16,
    height: 96,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 16,
    bottom: 96,
    toJSON: () => ({}),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  widthSpy.mockRestore();
  document.documentElement.removeAttribute('dir');
  resetBackdrop();
});

describe('the default layout', () => {
  const solve = (columns: number) => solveAnchorLayout(DEFAULT_LAYOUT.base, cards, columns, 12);

  it.each(COLUMNS)('places every card inside %i columns without overlap, in sizes the cards offer', (columns) => {
    const placed = solve(columns);
    expect(Object.keys(placed).sort()).toEqual(Object.keys(SIZES).sort());
    const boxes = Object.entries(placed);
    for (const [id, a] of boxes) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(columns);
      if (FREE[id]) expect(a.w).toBeGreaterThanOrEqual(FREE[id].minW);
      else expect(SIZES[id]).toContainEqual({ w: a.w, h: a.h });
      for (const [, b] of boxes) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  it.each(COLUMNS)('stacks clock and weather, search, the favorites strips and tools as one centred block at %i columns', (columns) => {
    const p = solve(columns);
    const wide = columns >= 12 ? 12 : 6;
    const start = Math.floor((columns - wide) / 2);
    expect(p.clock).toMatchObject({ x: start + wide / 2 - 3, y: 0, w: 3, h: 2 });
    expect(p.weather).toMatchObject({ x: start + wide / 2, y: 0, w: 3, h: 2 });
    expect(p.search).toMatchObject({ x: start, y: 2, w: wide, h: 1 });
    expect(p['favorites-ai']).toMatchObject({ x: start, y: 3, w: wide, h: 1 });
    expect(p['favorites-social']).toMatchObject({ x: start, y: 4, w: wide, h: 1 });
    expect(p['favorites-study']).toMatchObject({ x: start, y: 5, w: wide, h: 1 });
    expect(p.tools).toMatchObject({ x: start, y: 6, w: wide, h: 1 });
  });
});

describe('Time gap chained to the prayer card', () => {
  it.each(COLUMNS)('lays out at the end of the prayer card without overlap, at %i columns', (columns) => {
    const p = solveAnchorLayout(DEFAULT_LAYOUT.base, cards, columns, 12);
    const prayer = p['prayer-times'];
    const gap = p['time-gap'];
    // a phone has no room for 6 + 3 columns beside each other, so the solver steps the prayer card down to 2x1
    expect(prayer).toMatchObject(columns >= 12 ? { w: 6, h: 1 } : { w: 2, h: 1 });
    expect(gap).toMatchObject({ w: 3, h: 3 });
    expect(prayer && gap).toBeTruthy();
    if (!prayer || !gap) return;
    expect(gap.x).toBeGreaterThanOrEqual(0);
    expect(gap.x + gap.w).toBeLessThanOrEqual(columns);
    const apart = (a: typeof gap, b: typeof gap) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    for (const [id, other] of Object.entries(p)) if (id !== 'time-gap') expect(apart(gap, other)).toBe(true);
  });
});

describe('the page', () => {
  it('shows every card and the top bar', async () => {
    const { ui } = page();
    render(ui);
    for (const id of Object.keys(SIZES)) expect(await screen.findByTestId(`card-${id}`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'fnx.tools' })).toBeInTheDocument();
    // the header holds only the edit and settings icons; the sky, style and language choices sit in the settings sheet
    expect(screen.getByRole('button', { name: 'Edit layout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Sky' })).toBeNull();
  });

  it('holds the About section in its settings', async () => {
    const { ui } = page();
    render(ui);
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const sheet = await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 8000 });
    expect(within(sheet).getByRole('heading', { name: 'About' })).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'About fnx.tools' })).toHaveAttribute('href', '/about');
  });

  it('saves a move, and Reset to default brings the default back', async () => {
    const { ui, store } = page();
    render(ui);
    await screen.findByTestId('card-search');
    fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
    fireEvent.keyDown(await screen.findByRole('button', { name: 'Move Card clock' }), { key: 'ArrowDown' });
    await waitFor(() => expect(store.read<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION })).toBeDefined());
    const moved = store.read<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION });
    expect(moved?.base).not.toEqual(DEFAULT_LAYOUT.base);

    // the grid's own Reset writes the default layout back
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(store.read<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION })?.base).toEqual(DEFAULT_LAYOUT.base));
  });

  it('edit mode hides the grid info line (squares, window width, layout)', async () => {
    const { ui } = page();
    render(ui);
    await screen.findByTestId('card-search');
    fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
    await screen.findByRole('button', { name: 'Move Card clock' });
    const grid = document.querySelector('[class*="data-anchor-grid-info"]');
    expect(grid?.className).toContain('[&_[data-anchor-grid-info]]:hidden');
  });

  it('gives the header plates the same look whatever the background tone', async () => {
    const { ui } = page();
    render(ui);
    await screen.findByTestId('card-search');
    const title = () => screen.getByRole('heading', { name: 'fnx.tools' });
    for (const next of [
      { tone: 'dark', pageDark: false },
      { tone: 'light', pageDark: true },
      { tone: undefined, pageDark: false },
      { tone: 'light', pageDark: false },
    ] as const) {
      act(() => publishBackdrop(next));
      expect(title().closest('[data-backdrop-fit]')).toBeNull();
      expect(screen.getByRole('button', { name: 'Settings' }).closest('[data-backdrop-fit]')).toBeNull();
      expect(title().closest('[data-backdrop-plate]')).toHaveClass('bg-cards-surface');
    }
  });

  it('in Arabic the document is right to left and the first card starts on the right', async () => {
    const { ui } = page(undefined, ['ar']);
    render(ui);
    const first = await screen.findByTestId('card-clock');
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('heading', { name: 'fnx.tools' })).toBeInTheDocument();
    const item = first.closest('.fenix-anchor-grid-item') as HTMLElement;
    const second = (await screen.findByTestId('card-weather')).closest('.fenix-anchor-grid-item') as HTMLElement;
    const left = (el: HTMLElement) => Number.parseFloat(/translate\(([-\d.]+)px/.exec(el.style.transform)?.[1] ?? el.style.left);
    expect(left(item)).toBeGreaterThan(left(second));
  });
});

describe('the grid density', () => {
  // The probe is sized by the square's side; the area carries the gap (both in Fenix spacing steps).
  const grid = () => {
    const area = document.querySelector<HTMLElement>('.fenix-anchor-grid');
    return {
      gap: area?.style.getPropertyValue('--card-grid-gap'),
      cell: area?.querySelector<HTMLElement>('[aria-hidden]')?.style.blockSize,
    };
  };

  it('gives the grid a 4 px gap and a 64 px square when nothing is saved', async () => {
    const { ui } = page();
    render(ui);
    await screen.findByTestId('card-search');
    await waitFor(() => expect(grid()).toEqual({ gap: 'calc(var(--spacing) * 1)', cell: 'calc(var(--spacing) * 16)' }));
  });

  it('gives the grid the saved gap and square size', async () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write(DENSITY_KEY, { gap: 12, size: 72 }, DENSITY_VERSION);
    const { ui } = page(store);
    render(ui);
    await screen.findByTestId('card-search');
    await waitFor(() => expect(grid()).toEqual({ gap: 'calc(var(--spacing) * 3)', cell: 'calc(var(--spacing) * 18)' }));
  });
});

describe('while the welcome shows', () => {
  const firstVisit = () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('home.offer', { done: true }, 1);
    const { ui } = page(store);
    store.remove('welcome.done');
    return ui;
  };
  const behind = (name: string) => screen.getByRole('button', { name, hidden: true }).closest('[inert]');

  it('keeps the header, the grid and the footer out of reach, and the welcome heading is the only h1', async () => {
    render(firstVisit());
    await screen.findByText('Home for your internet', {}, { timeout: 8000 });
    expect(behind('Edit layout')).not.toBeNull();
    expect(behind('Settings')).not.toBeNull();
    expect(screen.getByTestId('card-search').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('contentinfo', { hidden: true }).closest('[inert]')).not.toBeNull();
    const h1s = screen.getAllByRole('heading', { level: 1, hidden: true });
    expect(screen.getByRole('heading', { level: 1, name: 'fnx.tools', hidden: true }).closest('[inert]')).not.toBeNull();
    expect(h1s.filter((h) => h.closest('[inert]') === null).map((h) => h.textContent)).toEqual(['Home for your internet']);
  });

  it('has one h1 that is not out of reach while the welcome step loads', () => {
    render(firstVisit());
    const reachable = screen.getAllByRole('heading', { level: 1, hidden: true }).filter((h) => h.closest('[inert]') === null);
    expect(reachable).toHaveLength(1);
  });

  it.each(['Later', "Don't show again"])('gives the page back after %s', async (label) => {
    render(firstVisit());
    await screen.findByText('Home for your internet', {}, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(behind('Edit layout')).toBeNull());
    expect(screen.getByTestId('card-search').closest('[inert]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit layout' })).toBeEnabled();
    expect(screen.getByRole('heading', { level: 1, name: 'fnx.tools' })).toBeInTheDocument();
  });
});
