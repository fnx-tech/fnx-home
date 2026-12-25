import { FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Language } from '../../platform/language/languages';
import { deviceStore } from '../../platform/store/appDeviceStore';
import { FAVORITES_KEY, FAVORITES_VERSION } from '../../platform/tools/favorites';
import { listTools, matchTools, type Tool } from '../../platform/tools/tools';
import { usage } from '../../platform/usage/usage';
import { card } from './card';
import { gridFit, linesTaken, shelfLayout, stripFit, tileLayout, tileScale } from './fit';
import { OptionsPart } from './OptionsPart';
import {
  DEFAULTS,
  readOptions,
  reorderFavorites,
  shapeOf,
  startFromStars,
  type ToolsOptions,
  toggleFavorite,
  upgradeOptions,
} from './options';
import { ToolsBrowser } from './ToolsBrowser';
import { ToolsCard } from './ToolsCard';
import { ToolsView, type ToolsViewProps } from './ToolsView';
import ar from './words/ar.json';
import en from './words/en.json';

const WORDS: Record<'en' | 'ar', Record<string, string>> = { en, ar };
const words = (language: 'en' | 'ar') => (key: string) => WORDS[language][key] ?? key;

function show(
  language: 'en' | 'ar',
  tools: readonly Tool[] = listTools(),
  size: { w: number; h: number } = { w: 12, h: 1 },
  more: Partial<Pick<ToolsViewProps, 'surface' | 'surfaceColor' | 'options' | 'openOptions'>> = {},
) {
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <TooltipProvider>
        <ToolsView t={words(language)} language={language} w={size.w} h={size.h} tools={tools} {...more} />
      </TooltipProvider>
    </FenixAppProvider>,
  );
}

const shelf = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-part="shelf"]');

describe('tools card', () => {
  afterEach(cleanup);

  it('does not touch the page direction', () => {
    document.documentElement.dir = 'ltr';
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <ToolsCard box={{ w: 12, h: 1, size: '12x1', language: 'ar' as Language, t: (k: string) => k, options: DEFAULTS, id: 'tools' }} />
        </TooltipProvider>
      </FenixAppProvider>,
    );
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('opens the chooser from the face and stores a tick through the box, when the box can store options', async () => {
    const setOptions = vi.fn();
    const openOptions = vi.fn();
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <ToolsCard
            box={{
              w: 6,
              h: 3,
              size: '6x3',
              language: 'en' as Language,
              t: words('en'),
              options: { show: 'favorites', favorites: [] },
              id: 'tools',
              openOptions,
              setOptions,
            }}
          />
        </TooltipProvider>
      </FenixAppProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Choose tools/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /BentoPDF/ }));
    expect(openOptions).not.toHaveBeenCalled();
    expect(setOptions).toHaveBeenCalledWith({ show: 'favorites', chosen: true, favorites: ['bentopdf'] });
  });

  it('has no button for a category without tools', () => {
    show(
      'en',
      listTools().filter((t) => t.category !== 'images'),
    );
    expect(screen.queryByRole('button', { name: 'Images and media' })).toBeNull();
    expect(screen.getByRole('button', { name: /All tools/ })).toBeInTheDocument();
  });

  it("draws the All tools count in the button's own foreground, not in a badge that takes a tone's dark text", () => {
    show('en');
    const button = screen.getByRole('button', { name: /All tools/ });
    expect(button.querySelector('[data-slot="badge"]')).toBeNull();
    const count = button.querySelector('[data-part="count"]');
    expect(count).toHaveClass('rounded-pill', 'bg-primary-foreground');
    expect(count).toHaveTextContent(String(listTools().length));
    expect(count).toHaveClass('text-primary');
  });

  it('opens Images filtered to the image tools, each a link to its path', async () => {
    show('en');
    fireEvent.click(screen.getByRole('button', { name: 'Images and media' }));
    const dialog = await screen.findByRole('dialog');
    const imageTools = listTools().filter((t) => t.category === 'images');
    expect(imageTools.length).toBeGreaterThan(0);
    for (const tool of imageTools) {
      expect(within(dialog).getByRole('link', { name: new RegExp(tool.name.en) })).toHaveAttribute('href', tool.path);
    }
    expect(within(dialog).getAllByRole('link')).toHaveLength(imageTools.length);
  });

  it('shows the Arabic names and summaries in Arabic', async () => {
    show('ar');
    fireEvent.click(screen.getByRole('button', { name: /كل الأدوات/ }));
    const dialog = await screen.findByRole('dialog');
    for (const tool of listTools()) {
      const link = within(dialog).getByRole('link', { name: new RegExp(tool.summary.ar) });
      expect(link).toHaveAttribute('href', tool.path);
      expect(link).toHaveTextContent(tool.name.ar);
    }
  });

  it('lists every tool in All tools, also as a grid', async () => {
    show('en', listTools(), { w: 6, h: 3 });
    fireEvent.click(screen.getByRole('button', { name: /All tools/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('link')).toHaveLength(listTools().length);
  });
});

describe('tools card: shape by size', () => {
  afterEach(cleanup);

  it('is a strip one row tall and a grid from two rows', () => {
    expect(shapeOf(1)).toBe('strip');
    expect(shapeOf(2)).toBe('grid');
    expect(shapeOf(6)).toBe('grid');
  });

  it('draws buttons at 12x1 and tiles with the tool count at 6x3', () => {
    const strip = shelf(show('en').container);
    expect(strip?.dataset.shape).toBe('strip');
    expect(strip?.querySelector('[data-part="tile-button"]')).toBeNull();
    cleanup();
    const grid = shelf(show('en', listTools(), { w: 6, h: 3 }).container);
    expect(grid?.dataset.shape).toBe('grid');
    // the first category shown is Students (no layout here, so the estimate holds only a tile and All tools)
    const first = screen.getByRole('button', { name: /Students and academics/ });
    expect(first).toHaveAttribute('data-part', 'tile-button');
    const count = listTools().filter((t) => t.category === 'students').length;
    expect(first).toHaveTextContent(count === 1 ? '1 tool' : `${count} tools`);
    expect(screen.getByRole('button', { name: /All tools/ })).toHaveAttribute('data-part', 'tile-button');
  });

  it('is free-size from 4x1, starting as the 12x1 strip', () => {
    expect(card.startSize).toEqual({ w: 12, h: 1 });
    expect(card.freeResize).toMatchObject({ minW: 4, minH: 1 });
  });
});

describe('tools card: the fit', () => {
  const line = { width: 500, height: 36, rowHeight: 36, gap: 8, heading: 80 };

  it('keeps every button when they fit beside the label and All tools', () => {
    expect(stripFit({ ...line, items: [100, 100], all: 100 })).toBe(2);
  });

  it('drops buttons from the end until All tools fits on the line', () => {
    // 80 + 8 + 100 + 8 + 100 + 8 + 100 = 404; one more button (512) passes 500
    expect(stripFit({ ...line, items: [100, 100, 100, 100], all: 100 })).toBe(2);
    expect(linesTaken([80, 100, 100, 100], 500, 8)).toBe(1);
  });

  it('uses the second line when the height holds it', () => {
    expect(stripFit({ ...line, height: 80, items: [100, 100, 100, 100, 100, 100], all: 100 })).toBe(6);
  });

  it('shows nothing but All tools when no button fits', () => {
    expect(stripFit({ ...line, width: 200, items: [150], all: 100 })).toBe(0);
  });

  it('lays the grid out by the smallest tile, All tools in the last place', () => {
    const area = { width: 380, height: 160, gap: 8, tileWidth: 120, tileHeight: 76 };
    // 3 across, 2 down: 5 tiles and All tools
    expect(gridFit(area, 7)).toEqual({ columns: 3, rows: 2, shown: 5 });
    // they all fit: only the rows they need
    expect(gridFit(area, 2)).toEqual({ columns: 3, rows: 1, shown: 2 });
    expect(gridFit({ ...area, width: 100, height: 60 }, 7)).toEqual({ columns: 1, rows: 1, shown: 0 });
  });

  it('fills a large box with rows of tiles instead of one row and an empty band', () => {
    const tile = { gap: 8, tileWidth: 120, tileHeight: 76 };
    // 20x6 (1332 x 344 px of grid): two rows of four, not one row of eight
    expect(gridFit({ ...tile, width: 1332, height: 344 }, 7)).toEqual({ columns: 4, rows: 2, shown: 7 });
    // 8x5 (516 x 276 px): two rows of four fill the height
    expect(gridFit({ ...tile, width: 516, height: 276 }, 7)).toEqual({ columns: 4, rows: 2, shown: 7 });
    // 16x2 (one row high): every tile side by side, as before
    expect(gridFit({ ...tile, width: 1036, height: 72 }, 7)).toEqual({ columns: 8, rows: 1, shown: 7 });
  });

  it('prefers full rows to a layout with empty places', () => {
    // 6 places in 1332 x 344: three across two rows, not four with two places empty
    expect(gridFit({ width: 1332, height: 344, gap: 8, tileWidth: 120, tileHeight: 76 }, 5)).toEqual({ columns: 3, rows: 2, shown: 5 });
  });

  it('draws a larger icon and name in a larger tile', () => {
    expect(tileScale(0, 0)).toBe('regular');
    expect(tileScale(327, 100)).toBe('regular');
    expect(tileScale(123, 134)).toBe('tall');
    expect(tileScale(150, 168)).toBe('tall');
    expect(tileScale(327, 168)).toBe('roomy');
  });

  it('draws the regular tile where the grid is not measured', () => {
    show('en', listTools(), { w: 20, h: 6 });
    expect(document.body.querySelector('[data-part="grid"]')?.getAttribute('data-scale')).toBe('regular');
  });
});

describe('tools card: my tools', () => {
  afterEach(cleanup);
  const mine: ToolsOptions = { show: 'favorites', favorites: ['squoosh', 'bentopdf', 'excalidraw'] };

  it('keeps the order through a reorder, a save and a read', () => {
    const moved = reorderFavorites(mine, ['excalidraw', 'squoosh', 'bentopdf']);
    const stored = JSON.parse(JSON.stringify(moved));
    expect(upgradeOptions(stored).favorites).toEqual(['excalidraw', 'squoosh', 'bentopdf']);
    expect(readOptions(stored)).toEqual(moved);
  });

  it('adds a ticked tool at the end, drops an unticked one, and keeps ids of missing tools last', () => {
    expect(toggleFavorite(mine, 'drawio', true).favorites).toEqual(['squoosh', 'bentopdf', 'excalidraw', 'drawio']);
    expect(toggleFavorite(mine, 'bentopdf', false).favorites).toEqual(['squoosh', 'excalidraw']);
    const withGone = { ...mine, favorites: ['gone', ...mine.favorites] };
    expect(reorderFavorites(withGone, ['bentopdf', 'squoosh', 'excalidraw']).favorites).toEqual([
      'bentopdf',
      'squoosh',
      'excalidraw',
      'gone',
    ]);
  });

  it('reads broken options as the defaults', () => {
    expect(upgradeOptions(undefined)).toEqual(DEFAULTS);
    expect(readOptions({ show: 'nope', favorites: ['a', 3, 'a'] })).toEqual({ show: 'categories', favorites: ['a'] });
  });

  it('shows the chosen tools in their order as links', () => {
    show('en', listTools(), { w: 20, h: 1 }, { options: mine });
    const names = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(names).toEqual(['/squoosh/', '/bentopdf/', '/excalidraw/'].slice(0, names.length));
    expect(names.length).toBeGreaterThan(0);
  });

  it('offers Choose tools when none is chosen, which opens the options', () => {
    const openOptions = vi.fn();
    show('en', listTools(), { w: 6, h: 3 }, { options: { show: 'favorites', favorites: [] }, openOptions });
    expect(screen.getByText('No tools chosen yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Choose tools/ }));
    expect(openOptions).toHaveBeenCalledOnce();
  });
});

describe('tools card: my tools start from the stars', () => {
  afterEach(() => {
    cleanup();
    deviceStore.remove(FAVORITES_KEY);
  });

  function mount(options: ToolsOptions, setOptions = vi.fn()) {
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <ToolsCard
            box={{
              w: 20,
              h: 1,
              size: '20x1',
              language: 'en' as Language,
              t: words('en'),
              options,
              id: 'tools',
              setOptions,
              openOptions: vi.fn(),
            }}
          />
        </TooltipProvider>
      </FenixAppProvider>,
    );
    return setOptions;
  }
  const links = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

  it('shows the starred tools in their order while the widget has chosen none', () => {
    deviceStore.write(FAVORITES_KEY, ['excalidraw', 'squoosh'], FAVORITES_VERSION);
    mount({ show: 'favorites', favorites: [] });
    expect(links().slice(0, 2)).toEqual(['/excalidraw/', '/squoosh/']);
  });

  it("keeps the widget's own list once it has one", () => {
    deviceStore.write(FAVORITES_KEY, ['excalidraw', 'squoosh'], FAVORITES_VERSION);
    mount({ show: 'favorites', favorites: ['bentopdf'] });
    expect(links()).toEqual(['/bentopdf/']);
  });

  it('stores the stars as its own list on the first change', () => {
    expect(startFromStars({ show: 'favorites', favorites: [] }, ['excalidraw', 'squoosh'])).toEqual({
      show: 'favorites',
      favorites: ['excalidraw', 'squoosh'],
    });
    expect(startFromStars({ show: 'favorites', favorites: [] }, [])).toEqual({ show: 'favorites', favorites: [] });
    const ticked = toggleFavorite(startFromStars(DEFAULTS, ['excalidraw', 'squoosh']), 'bentopdf', true);
    expect(ticked.favorites).toEqual(['excalidraw', 'squoosh', 'bentopdf']);
  });

  it('keeps an emptied list empty: the stars no longer fill it once the visitor has changed it', () => {
    const starred = ['excalidraw', 'squoosh'];
    const first = toggleFavorite(startFromStars(readOptions({ show: 'favorites', favorites: [] }), starred), 'excalidraw', false);
    const second = toggleFavorite(first, 'squoosh', false);
    expect(second.favorites).toEqual([]);
    const stored = readOptions(JSON.parse(JSON.stringify(second)));
    expect(startFromStars(stored, starred).favorites).toEqual([]);
    expect(startFromStars(reorderFavorites({ show: 'favorites', favorites: [] }, []), starred).favorites).toEqual([]);
  });

  it('still fills from the stars for options stored before the visitor could empty the list', () => {
    expect(startFromStars(readOptions({ show: 'favorites', favorites: [] }), ['squoosh']).favorites).toEqual(['squoosh']);
  });

  it('says "No tools chosen yet" on the face when the visitor emptied the list, whatever is starred', () => {
    deviceStore.write(FAVORITES_KEY, ['squoosh'], FAVORITES_VERSION);
    mount({ show: 'favorites', chosen: true, favorites: [] });
    expect(screen.getByText('No tools chosen yet')).toBeInTheDocument();
  });

  it('starts empty when nothing is starred', () => {
    mount({ show: 'favorites', favorites: [] });
    expect(screen.getByText('No tools chosen yet')).toBeInTheDocument();
  });
});

describe('tools card: the chooser', () => {
  afterEach(cleanup);

  function Sheet({ start, seen }: { start: ToolsOptions; seen: (next: ToolsOptions) => void }) {
    const [value, setValue] = useState(start);
    return (
      <OptionsPart
        value={value}
        onChange={(next) => {
          setValue(next);
          seen(next);
        }}
        t={words('en')}
        language={'en' as Language}
        locked={false}
        openKeys={[]}
      />
    );
  }

  it('ticks the chosen tools and adds a ticked one at the end', async () => {
    const seen = vi.fn();
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <Sheet start={{ show: 'favorites', favorites: ['squoosh'] }} seen={seen} />
        </TooltipProvider>
      </FenixAppProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Choose tools/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(listTools().length);
    expect(within(dialog).getByRole('checkbox', { name: /Squoosh/ })).toHaveAttribute('data-state', 'checked');
    expect(within(dialog).getByRole('checkbox', { name: /BentoPDF/ })).toHaveAttribute('data-state', 'unchecked');
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /BentoPDF/ }));
    expect(seen).toHaveBeenLastCalledWith({ show: 'favorites', chosen: true, favorites: ['squoosh', 'bentopdf'] });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Squoosh/ }));
    expect(seen).toHaveBeenLastCalledWith({ show: 'favorites', chosen: true, favorites: ['bentopdf'] });
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'excal' } });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1);
  });
});

describe('tools card: the tools dialog', () => {
  afterEach(cleanup);

  async function openAll() {
    show('en');
    fireEvent.click(screen.getByRole('button', { name: /All tools/ }));
    return screen.findByRole('dialog');
  }

  it('searches names and summaries', async () => {
    const dialog = await openAll();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'pdf' } });
    const expected = matchTools(listTools(), 'pdf');
    expect(expected.length).toBeGreaterThan(0);
    expect(
      within(dialog)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(expected.map((tool) => tool.path));
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zzzz' } });
    expect(within(dialog).queryAllByRole('link')).toHaveLength(0);
  });

  it('filters by category, and the filter works with the search', async () => {
    const dialog = await openAll();
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Diagrams' }));
    const diagrams = listTools().filter((tool) => tool.category === 'diagrams');
    expect(within(dialog).getAllByRole('link')).toHaveLength(diagrams.length);
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'draw' } });
    const both = matchTools(diagrams, 'draw');
    expect(within(dialog).getAllByRole('link')).toHaveLength(both.length);
    fireEvent.click(within(dialog).getByRole('radio', { name: 'All' }));
    expect(within(dialog).getAllByRole('link')).toHaveLength(matchTools(listTools(), 'draw').length);
  });

  it('shows each tool with its summary and category', async () => {
    const dialog = await openAll();
    const tool = listTools()[0] as Tool;
    const link = within(dialog).getByRole('link', { name: new RegExp(tool.name.en) });
    expect(link).toHaveTextContent(tool.summary.en);
    expect(link).toHaveTextContent(WORDS.en[`card.tools.category.${tool.category}`] as string);
  });
});

describe('tools card: the tools browser', () => {
  afterEach(cleanup);

  it('works bare in a container, outside any dialog', () => {
    const tools = listTools();
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <div className="flex h-96 w-full flex-col">
            <ToolsBrowser start="all" from="visitor-page" tools={tools} language="en" t={words('en')} />
          </div>
        </TooltipProvider>
      </FenixAppProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('searchbox')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Category' })).toBeTruthy();
    const tool = tools[0] as Tool;
    expect(screen.getByRole('link', { name: new RegExp(tool.name.en) })).toHaveAttribute('href', tool.path);
  });

  function browser(props: Partial<React.ComponentProps<typeof ToolsBrowser>> = {}) {
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <ToolsBrowser start="all" from="visitor-page" tools={listTools()} language="en" t={words('en')} {...props} />
        </TooltipProvider>
      </FenixAppProvider>,
    );
  }

  it('says how many tools it searches in the search field', () => {
    browser();
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', `Search ${listTools().length} tools`);
  });

  it('keeps the search field close to the top without a heading, and spaced under one', () => {
    browser();
    expect(screen.getByRole('searchbox').closest('[data-slot="input-group"]')?.className ?? '').not.toContain('mt-2');
    cleanup();
    browser({ heading: <h2>Tools</h2> });
    expect(screen.getByRole('searchbox').closest('[data-slot="input-group"]')?.className ?? '').toContain('mt-2');
  });

  it('counts a tool opened from the place it was given', () => {
    const spy = vi.spyOn(usage, 'toolOpened').mockImplementation(() => undefined);
    browser({ from: 'tools-dialog' });
    const first = listTools()[0] as Tool;
    const link = screen.getAllByRole('link').find((one) => one.getAttribute('href') === first.path) as HTMLElement;
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(spy).toHaveBeenCalledWith(first.id, 'tools-dialog');
    spy.mockRestore();
  });

  it('lists the rows in two columns when asked, and in one column by default', () => {
    browser({ columns: 2 });
    expect(screen.getByRole('list', { name: 'Tools' }).className).toContain('md:grid-cols-2');
    cleanup();
    browser();
    expect(screen.getByRole('list', { name: 'Tools' }).className).not.toContain('grid-cols-2');
  });
});

describe('tools card: its own design under each surface', () => {
  afterEach(cleanup);

  it('is drawn without a Fenix Card by default', () => {
    expect(card.face).toBe('none');
  });

  it('Default is its own shelf in the Fenix card look: the card corner on strip and grid, the card fill and edge, and the primary mark', () => {
    const wide = shelf(show('en').container);
    expect(wide?.getAttribute('data-surface')).toBe('own');
    expect(wide?.className).toMatch(/rounded-tilt-cards-xl/);
    expect(wide?.className).toMatch(/bg-cards-surface/);
    expect(wide?.className).toMatch(/border-cards-line/);
    expect(wide?.className).toMatch(/shadow-surface/);
    expect(wide?.className).not.toMatch(/rounded-pill|rounded-3xl|ring-1|shadow-md|bg-linear/);
    expect(wide?.querySelector('[data-part="mark"]')?.className).toMatch(/bg-primary/);
    cleanup();
    const grid = shelf(show('en', listTools(), { w: 6, h: 3 }).container);
    expect(grid?.className).toMatch(/rounded-tilt-cards-xl/);
  });

  it('Solid leaves the frame to the platform Card: no shape, fill or edge of its own', () => {
    const own = shelf(show('en', listTools(), undefined, { surface: 'solid' }).container);
    expect(own?.getAttribute('data-surface')).toBe('card');
    expect(own?.className).not.toMatch(/rounded|bg-cards|border-cards|shadow/);
    expect(screen.getByRole('button', { name: /All tools/ })).toBeInTheDocument();
  });

  it('Transparent keeps the shape with no fill, edge or shadow, and the mark loses its disc', () => {
    const own = shelf(show('en', listTools(), undefined, { surface: 'transparent' }).container);
    expect(own?.getAttribute('data-surface')).toBe('none');
    expect(own?.className).toMatch(/rounded-tilt-cards-xl/);
    expect(own?.className).not.toMatch(/bg-|border-cards|shadow/);
    expect(own?.style.backgroundColor).toBe('');
    expect(own?.querySelector('[data-part="mark"]')?.className).not.toMatch(/bg-primary/);
  });

  it('Colour fills the shelf with the picked colour instead of its own', () => {
    const surfaceColor = 'rgb(var(--palette-rose-soft))';
    const own = shelf(show('en', listTools(), undefined, { surface: 'color', surfaceColor }).container);
    expect(own?.getAttribute('data-surface')).toBe('colour');
    expect(own?.style.backgroundColor).toBe(surfaceColor);
    expect(own?.className).not.toMatch(/bg-cards|bg-linear/);
    expect(own?.className).toMatch(/border-cards-line/);
    expect(own?.className).toMatch(/shadow-surface/);
  });
});

describe('tools card: counting the openings', () => {
  const stay = (event: Event) => event.preventDefault();
  const mine: ToolsOptions = { show: 'favorites', favorites: ['squoosh'] };

  afterEach(() => {
    document.removeEventListener('click', stay);
    vi.restoreAllMocks();
    cleanup();
  });

  function count() {
    document.addEventListener('click', stay);
    return vi.spyOn(usage, 'toolOpened').mockImplementation(() => undefined);
  }

  it('counts a favourite tool opened from the strip', () => {
    const counted = count();
    show('en', listTools(), { w: 12, h: 1 }, { options: mine });
    fireEvent.click(screen.getByRole('link', { name: /Squoosh/ }));
    expect(counted).toHaveBeenCalledExactlyOnceWith('squoosh', 'tools-card');
  });

  it('counts a favourite tool opened from the grid', () => {
    const counted = count();
    show('en', listTools(), { w: 6, h: 3 }, { options: mine });
    fireEvent.click(screen.getByRole('link', { name: /Squoosh/ }));
    expect(counted).toHaveBeenCalledExactlyOnceWith('squoosh', 'tools-card');
  });

  it('counts a tool opened from a row of the tools dialog', async () => {
    const counted = count();
    show('en');
    fireEvent.click(screen.getByRole('button', { name: /All tools/ }));
    const dialog = await screen.findByRole('dialog');
    const tool = listTools()[0] as Tool;
    fireEvent.click(within(dialog).getByRole('link', { name: new RegExp(tool.name.en) }));
    expect(counted).toHaveBeenCalledWith(tool.id, 'tools-dialog');
  });

  it('counts nothing for a category button or the chooser', () => {
    const counted = count();
    show('en');
    fireEvent.click(screen.getByRole('button', { name: 'Images and media' }));
    expect(counted).not.toHaveBeenCalled();
  });
});

describe('tools card: a box too small for the full layout', () => {
  afterEach(cleanup);

  it('keeps the full layout where the box is not measured, and steps down by the shelf height', () => {
    expect(shelfLayout('strip', 0, true)).toEqual({ tight: false, heading: true });
    expect(shelfLayout('strip', 44, true).tight).toBe(false);
    // 40 px (the smallest cell) with the shelf's 8 px of padding holds no 36 px button
    expect(shelfLayout('strip', 40, true).tight).toBe(true);
    expect(shelfLayout('strip', 36, false).tight).toBe(false);
    // 132 px (16x2): the heading row and a 72 px tile
    expect(shelfLayout('grid', 132, true)).toEqual({ tight: false, heading: true });
    // 80 px (16x2 at the smallest cell): the heading goes before the tiles do
    expect(shelfLayout('grid', 80, true)).toEqual({ tight: false, heading: false });
    expect(shelfLayout('grid', 50, true)).toEqual({ tight: true, heading: false });
  });

  it('stacks the icon over the name in a tall tile, and drops the icon, then the count, as the tile gets shorter', () => {
    expect(tileLayout(0)).toEqual({ stacked: true, lines: 2, detail: true, dense: false });
    expect(tileLayout(114)).toEqual({ stacked: true, lines: 2, detail: true, dense: false });
    expect(tileLayout(72)).toEqual({ stacked: false, lines: 2, detail: true, dense: false });
    expect(tileLayout(50)).toEqual({ stacked: false, lines: 1, detail: true, dense: false });
    expect(tileLayout(40)).toEqual({ stacked: false, lines: 1, detail: false, dense: false });
  });

  it('keeps a two-line name whole in a tile too short for the count, in tight lines', () => {
    expect(tileLayout(54)).toEqual({ stacked: false, lines: 2, detail: false, dense: true });
    expect(tileLayout(52)).toEqual({ stacked: false, lines: 2, detail: false, dense: true });
    expect(tileLayout(68)).toEqual({ stacked: false, lines: 2, detail: true, dense: false });
  });

  it('draws a tile as a row of one item, so the style brackets sit beside it and take no line', () => {
    show('en', listTools(), { w: 6, h: 3 });
    const tile = screen.getByRole('button', { name: /Students and academics/ });
    expect(tile.className.split(' ')).not.toContain('flex-col');
    expect(Array.from(tile.children).filter((child) => child.getAttribute('data-slot') !== 'button-touch-area')).toHaveLength(1);
    expect(tile.querySelector('.line-clamp-2')).not.toBeNull();
  });

  describe('a strip by its real layout', () => {
    const originalObserver = globalThis.ResizeObserver;
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    const box = { width: 300, height: 40 };

    function rect(left: number, width: number, height: number): DOMRect {
      return { top: 0, bottom: height, left, right: left + width, width, height, x: left, y: 0, toJSON: () => ({}) };
    }

    beforeEach(() => {
      globalThis.ResizeObserver = class {
        constructor(private callback: ResizeObserverCallback) {}
        observe(target: Element) {
          this.callback([{ target, contentRect: { width: 100, height: 36 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
        }
        unobserve() {}
        disconnect() {}
      };
      // one line, left to right: the heading is 80 px (28 px when only its mark shows), every button 100 px, the gap 8 px
      HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
        if (this.dataset.part === 'shelf') return rect(0, 400, box.height);
        if (this.dataset.level !== undefined) return rect(0, box.width, 36);
        const parent = this.parentElement;
        if (parent?.dataset.level === undefined) return rect(0, 100, 36);
        let left = 0;
        for (const item of Array.from(parent.children)) {
          const heading = (item as HTMLElement).dataset.part === 'heading';
          const width = heading ? (item.querySelector('.sr-only') ? 28 : 80) : 100;
          if (item === this) return rect(left, width, 36);
          left += width + 8;
        }
        return rect(0, 100, 36);
      };
    });
    afterEach(() => {
      globalThis.ResizeObserver = originalObserver;
      HTMLElement.prototype.getBoundingClientRect = originalRect;
    });

    const flow = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-level]');

    it('keeps the heading while the line fits, and draws small buttons in a shelf shorter than a button', () => {
      box.width = 300;
      const { container } = show('en', listTools(), { w: 6, h: 1 });
      expect(flow(container)?.dataset.level).toBe('0');
      expect(container.querySelector('[data-part="heading"]')).not.toBeNull();
      expect(shelf(container)?.dataset.tight).toBe('true');
      expect(screen.getByRole('button', { name: /All tools/ }).className).toMatch(/\bh-8\b/);
    });

    it('draws only the mark, then drops the heading, while All tools still does not fit beside it', () => {
      box.width = 150;
      const marked = show('en', listTools(), { w: 6, h: 1 });
      expect(flow(marked.container)?.dataset.level).toBe('1');
      expect(marked.container.querySelector('[data-part="heading"] .sr-only')).not.toBeNull();
      cleanup();
      box.width = 120;
      const bare = show('en', listTools(), { w: 6, h: 1 });
      expect(flow(bare.container)?.dataset.level).toBe('2');
      expect(bare.container.querySelector('[data-part="heading"]')).toBeNull();
      expect(screen.getByRole('button', { name: /All tools/ })).toBeInTheDocument();
    });
  });
});
