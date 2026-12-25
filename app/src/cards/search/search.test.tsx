import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CardOptionsSheet } from '../../platform/cards/CardOptionsSheet';
import { card as stripCard } from '../../platform/cards/fixtures/strip/card';
import stripAr from '../../platform/cards/fixtures/strip/words/ar.json';
import stripEn from '../../platform/cards/fixtures/strip/words/en.json';
import { toGridCards } from '../../platform/cards/registry';
import { type CardBox, type CardFolder, defineCard } from '../../platform/cards/types';
import { useCardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { listTools, matchTools } from '../../platform/tools/tools';
import { usage } from '../../platform/usage/usage';
import { card } from './card';
import { searchMenu } from './menu';
import { SearchOptionsPart } from './OptionsPart';
import { DEFAULT_SHOWN, readOptions, toggleShown, upgradeOptions } from './options';
import { PROVIDERS, searchAddress } from './providers';
import { SearchCard } from './SearchCard';
import ar from './words/ar.json';
import en from './words/en.json';

const t = (key: string) => (en as Record<string, string>)[key] ?? key;
const box: CardBox = { w: 4, h: 1, size: '4x1', language: 'en', t, options: {}, id: 'search' };
const tools = listTools();

function setup(store = createDeviceStore(createMemoryBackend())) {
  const navigate = vi.fn();
  render(<SearchCard box={box} navigate={navigate} store={store} tools={tools} />);
  return { navigate, store, input: screen.getByRole('searchbox', { name: 'Search' }) };
}

function openMenu() {
  const trigger = screen.getByRole('button', { name: /Search engine/ });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
  return trigger;
}

describe('the search card', () => {
  it('uses the box language and leaves the page direction alone', () => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
    render(
      <SearchCard box={{ ...box, language: 'ar' }} navigate={vi.fn()} store={createDeviceStore(createMemoryBackend())} tools={tools} />,
    );
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
  });

  it('shows the short placeholder below 6 squares and the full one from 6', () => {
    setup();
    expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
    cleanup();
    render(<SearchCard box={{ ...box, w: 12 }} navigate={vi.fn()} store={createDeviceStore(createMemoryBackend())} tools={tools} />);
    expect(screen.getByPlaceholderText('Search our tools or the web')).toBeInTheDocument();
  });

  beforeAll(() => {
    // jsdom has no ResizeObserver, which the suggestion list (cmdk) needs.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(cleanup);

  it('draws the bar with Fenix classes only', () => {
    const { container } = render(
      <SearchCard box={box} navigate={vi.fn()} store={createDeviceStore(createMemoryBackend())} tools={tools} />,
    );
    expect(container.querySelector('search')?.getAttribute('style') ?? '').not.toContain('--search-fill');
    expect(container.querySelector('[data-slot="search-bar"]')?.className).toContain('bg-fields-surface');
  });

  it('gives a card without Transparent and Colour the Default surface whatever is stored', () => {
    const probe = defineCard({ ...card, id: 'probe', render: (b) => b.surface });
    const folders: CardFolder[] = [{ folder: 'probe', spec: probe, words: { en, ar } }];
    for (const stored of ['transparent', '#336699', 'solid']) {
      const settings = { copies: [], hidden: [], storedOptions: () => undefined, surfaceOf: () => stored };
      const rendered = toGridCards(folders, 'en', settings)[0]?.render({ w: 4, h: 1, size: undefined });
      expect(render(<div>{rendered}</div>).container.textContent).toBe(stored === 'solid' ? 'solid' : 'default');
      cleanup();
    }
  });

  it('lists the PDF tool first while typing "pdf", as options in a listbox', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'pdf' } });
    const list = screen.getByRole('listbox', { name: 'From our tools' });
    const options = within(list).getAllByRole('option');
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThanOrEqual(4);
    expect(options[0]).toHaveTextContent(tools.find((tool) => tool.id === 'bentopdf')?.name.en ?? '');
    expect(screen.getByText(/Press Enter to search the web/)).toBeInTheDocument();
  });

  it('moves through matches with the arrow keys and opens the chosen one on Enter', () => {
    const { input, navigate } = setup();
    fireEvent.change(input, { target: { value: 'convert' } });
    const found = matchTools(tools, 'convert');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith(found[1]?.path);
  });

  it('draws no row selected until the arrows or the pointer move to one; Enter then searches the web', () => {
    const { input, navigate } = setup();
    fireEvent.change(input, { target: { value: 'convert' } });
    for (const option of screen.getAllByRole('option')) expect(option).toHaveAttribute('aria-selected', 'false');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('q=convert'));
  });

  it('selects the row the pointer moves to, and Enter opens it', () => {
    const { input, navigate } = setup();
    fireEvent.change(input, { target: { value: 'convert' } });
    const found = matchTools(tools, 'convert');
    fireEvent.pointerMove(screen.getAllByRole('option')[1] as HTMLElement);
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith(found[1]?.path);
  });

  it('counts a tool opened from the matches, and a web search counts nothing', () => {
    const counted = vi.spyOn(usage, 'toolOpened').mockImplementation(() => undefined);
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'convert' } });
    const found = matchTools(tools, 'convert');
    fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);
    expect(counted).toHaveBeenCalledExactlyOnceWith(found[0]?.id, 'search');
    counted.mockClear();
    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(counted).not.toHaveBeenCalled();
    counted.mockRestore();
  });

  it('closes the list with Escape', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'pdf' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('never searches on Escape, and never on an empty value', () => {
    const { input, navigate } = setup();
    fireEvent.change(input, { target: { value: 'pdf' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves the arrow keys and Escape of the provider menu alone', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'pdf' } });
    const trigger = screen.getByRole('button', { name: /Search engine/ });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.getByRole('listbox', { name: 'From our tools' })).toBeInTheDocument();
  });

  it('opens the chosen provider with the words encoded on Enter', () => {
    const { input, navigate } = setup();
    fireEvent.change(input, { target: { value: 'tea & sugar' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith('https://www.google.com/search?q=tea%20%26%20sugar');
  });

  it('uses the saved provider and reads it back after a restart', () => {
    const backend = createMemoryBackend();
    createDeviceStore(backend).write('card.search.provider', 'duckduckgo', 1);
    const { input, navigate } = setup(createDeviceStore(backend));
    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(navigate).toHaveBeenCalledWith('https://duckduckgo.com/?q=zzz');
  });

  it('gives every engine its own icon path under /favicons/', () => {
    const paths = PROVIDERS.map((p) => p.icon);
    for (const path of paths) expect(path).toMatch(/^\/favicons\/[a-z.]+\.(ico|png|svg|webp)$/);
    expect(new Set(paths).size).toBe(PROVIDERS.length);
  });

  it('shows the picked engine beside its icon, and only the default engines in the picker', () => {
    setup();
    const trigger = openMenu();
    expect(trigger).toHaveTextContent('Google');
    expect(trigger.querySelector('svg, img')).not.toBeNull();
    const radios = screen.getAllByRole('menuitemradio');
    expect(radios).toHaveLength(DEFAULT_SHOWN.length);
    expect(radios.map((r) => r.textContent)).not.toContain('Yahoo');
    expect(radios[2]).toHaveTextContent('DuckDuckGo');
  });

  it('has no checkboxes in the menu, and ends with "Choose providers…" after a separator', () => {
    const openOptions = vi.fn();
    render(<SearchCard box={{ ...box, openOptions }} navigate={vi.fn()} store={createDeviceStore(createMemoryBackend())} tools={tools} />);
    openMenu();
    expect(screen.queryAllByRole('menuitemcheckbox')).toHaveLength(0);
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Choose providers…' }));
    expect(openOptions).toHaveBeenCalledTimes(1);
  });

  it('lists only the shown engines in the menu', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('card.search.options', { shown: ['google', 'yahoo'] }, 1);
    setup(store);
    openMenu();
    expect(screen.getAllByRole('menuitemradio').map((r) => r.textContent)).toEqual(['Google', 'Yahoo']);
  });

  it('hides "Choose providers…" when the card cannot open its options', () => {
    setup();
    openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Choose providers…' })).toBeNull();
  });

  it('shows the first ticked engine when the saved one is no longer offered', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('card.search.provider', 'yahoo', 1);
    setup(store);
    expect(screen.getByRole('button', { name: /Search engine/ })).toHaveTextContent('Google');
  });
});

describe('the provider addresses', () => {
  it.each([
    ['google', 'https://www.google.com/search?q='],
    ['bing', 'https://www.bing.com/search?q='],
    ['duckduckgo', 'https://duckduckgo.com/?q='],
    ['brave', 'https://search.brave.com/search?q='],
    ['yahoo', 'https://search.yahoo.com/search?p='],
    ['yandex', 'https://yandex.com/search/?text='],
    ['ecosia', 'https://www.ecosia.org/search?q='],
    ['startpage', 'https://www.startpage.com/sp/search?query='],
    ['qwant', 'https://www.qwant.com/?q='],
    ['baidu', 'https://www.baidu.com/s?wd='],
    ['perplexity', 'https://www.perplexity.ai/search?q='],
    ['chatgpt', 'https://chatgpt.com/?q='],
    ['youtube', 'https://www.youtube.com/results?search_query='],
    ['wikipedia', 'https://en.wikipedia.org/w/index.php?search='],
    ['scholar', 'https://scholar.google.com/scholar?q='],
  ])('%s builds its address with the words encoded', (id, base) => {
    const provider = PROVIDERS.find((p) => p.id === id);
    expect(provider).toBeDefined();
    if (provider) expect(searchAddress(provider, 'tea & سكر')).toBe(`${base}tea%20%26%20%D8%B3%D9%83%D8%B1`);
  });

  it('has a row above for every provider', () => {
    expect(PROVIDERS).toHaveLength(15);
  });

  it('sends Wikipedia to the Arabic site on the Arabic page', () => {
    const wiki = PROVIDERS.find((p) => p.id === 'wikipedia');
    expect(wiki && searchAddress(wiki, 'x', 'ar')).toBe('https://ar.wikipedia.org/w/index.php?search=x');
  });
});

describe('the card options', () => {
  const inCatalogOrder = [...DEFAULT_SHOWN].sort((a, b) => PROVIDERS.findIndex((p) => p.id === a) - PROVIDERS.findIndex((p) => p.id === b));

  it('keeps the default set when nothing usable is stored, and drops unknown ids', () => {
    expect(readOptions(undefined).shown).toEqual(inCatalogOrder);
    expect(readOptions({ shown: [] }).shown).toEqual(inCatalogOrder);
    expect(readOptions({ shown: ['yahoo', 'nope'] }).shown).toEqual(['yahoo']);
  });

  it('upgrades older or damaged values to a full set', () => {
    expect(upgradeOptions({ shown: ['qwant', 'google'] }, 0).shown).toEqual(['google', 'qwant']);
    expect(upgradeOptions('junk', 0).shown).toEqual(inCatalogOrder);
  });

  it('refuses to untick the last engine or the active one', () => {
    expect(toggleShown({ shown: ['bing'] }, 'bing', false, 'google')).toEqual({ shown: ['bing'] });
    expect(toggleShown({ shown: ['google', 'bing'] }, 'google', false, 'google').shown).toEqual(['google', 'bing']);
    expect(toggleShown({ shown: ['google', 'bing'] }, 'bing', false, 'google').shown).toEqual(['google']);
    expect(toggleShown({ shown: ['google'] }, 'yahoo', true, 'google').shown).toEqual(['google', 'yahoo']);
  });

  it('holds the checklist of shown engines in the options sheet and disables the last ticked engine', () => {
    const onChange = vi.fn();
    render(<SearchOptionsPart value={{ shown: ['google'] }} onChange={onChange} t={t} language="en" locked={false} openKeys={[]} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(PROVIDERS.length);
    expect(screen.getByRole('checkbox', { name: 'Google' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yahoo' }));
    expect(onChange).toHaveBeenCalledWith({ shown: ['google', 'yahoo'] });
    cleanup();
  });
});

const SHEET_WORDS = {
  'card-options.title': 'Card options',
  'card-options.close': 'Close',
  'card-options.surface': 'Surface',
  'card-options.surface.default': 'Default',
  'card-options.surface.solid': 'Solid',
  'card-options.surface.transparent': 'Transparent',
  'card-options.surface.colour': 'Colour',
  'card-options.colour': 'Card colour',
  'card-options.card': 'Card settings',
  'card-options.locked': 'Built in',
  'card-options.duplicate': 'Duplicate',
  'card-options.remove': 'Remove',
  'card-options.saved': 'Saved',
} as const;

function SheetOf({ folder, id }: { folder: CardFolder; id: string }) {
  const settings = useCardSettings([folder], createDeviceStore(createMemoryBackend()));
  return (
    <DeviceCapabilitiesProvider>
      <CardOptionsSheet id={id} onClose={() => {}} settings={settings} language="en" t={(key) => SHEET_WORDS[key]} />
    </DeviceCapabilitiesProvider>
  );
}

describe('the surface choices in the options sheet', () => {
  afterEach(cleanup);

  it('offers the search card neither Transparent nor Colour, and another card both', () => {
    render(<SheetOf folder={{ folder: 'search', spec: card, words: { en, ar } }} id="search" />);
    expect(screen.getByRole('radio', { name: 'Default' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Solid' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Transparent' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Colour' })).not.toBeInTheDocument();
    cleanup();
    render(<SheetOf folder={{ folder: 'strip', spec: stripCard, words: { en: stripEn, ar: stripAr } }} id="strip-ai" />);
    expect(screen.getByRole('radio', { name: 'Transparent' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Colour' })).toBeInTheDocument();
  });
});

describe('fitting its box', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('uses the short placeholder when the bar is drawn too narrow for the full one, even from 8 squares', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 320,
      height: 40,
      top: 0,
      left: 0,
      right: 320,
      bottom: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    render(<SearchCard box={{ ...box, w: 8, size: '8x1' }} store={createDeviceStore(createMemoryBackend())} tools={tools} />);
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search');
  });

  it('keeps the full placeholder in a wide drawn bar', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 540,
      height: 64,
      top: 0,
      left: 0,
      right: 540,
      bottom: 64,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    render(<SearchCard box={{ ...box, w: 8, size: '8x1' }} store={createDeviceStore(createMemoryBackend())} tools={tools} />);
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search our tools or the web');
  });

  it('puts the engine picker aside, rule and all, when the field cannot show its placeholder whole', () => {
    const field = (textRoom: number) => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 172, height: 40 } as DOMRect);
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(textRoom);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        font: '',
        measureText: () => ({ width: 37 }),
      } as unknown as CanvasRenderingContext2D);
      render(<SearchCard box={box} store={createDeviceStore(createMemoryBackend())} tools={tools} />);
    };
    field(29);
    expect(screen.queryByRole('button', { name: /Search engine/ })).toBeNull();
    expect(document.querySelector('[data-slot="search-bar-children"]')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search');
    cleanup();
    vi.restoreAllMocks();
    field(45);
    expect(screen.getByRole('button', { name: /Search engine/ })).toBeInTheDocument();
  });

  it('lets the engine picker step aside in a box of 10rem or less', () => {
    setup();
    expect(screen.getByRole('button', { name: /Search engine/ }).className).toContain('[@container(max-width:10rem)]:hidden');
  });
});

describe('the field in a short box', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('a wide card in a 40 px cell uses the 32 px field, a taller one the 36 px field', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const heightOf = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    const field = (height: number) => {
      heightOf.mockReturnValue({ width: 640, height } as DOMRect);
      const view = render(
        <SearchCard
          box={{ ...box, w: 8, size: '8x1' }}
          navigate={vi.fn()}
          store={createDeviceStore(createMemoryBackend())}
          tools={tools}
        />,
      );
      const input = screen.getByRole('searchbox', { name: 'Search' });
      const className = input.className;
      view.unmount();
      return className;
    };
    expect(field(40)).not.toBe(field(64));
  });

  it('under the typed words, the keyboard line stays for a mouse and the touch line takes over on a touch screen', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: 'zzzz' } });
    const keyboard = document.querySelector('[data-hint="keyboard"]');
    const touch = document.querySelector('[data-hint="touch"]');
    expect(keyboard?.textContent).toBe('Press Enter to search the web · Google');
    expect(keyboard?.className).toContain('pointer-coarse:hidden');
    expect(touch?.textContent).toBe('Search the web with Google');
    expect(touch?.className).toContain('hidden');
    expect(touch?.className).toContain('pointer-coarse:inline');
  });

  it('the touch line names the chosen engine, in Arabic too', () => {
    const store = createDeviceStore(createMemoryBackend());
    const arabic = (key: string) => (ar as Record<string, string>)[key] ?? key;
    render(<SearchCard box={{ ...box, language: 'ar', t: arabic }} navigate={vi.fn()} store={store} tools={tools} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz' } });
    expect(document.querySelector('[data-hint="touch"]')?.textContent).toBe('ابحث في الويب عبر Google');
    expect(document.querySelector('[data-hint="keyboard"]')?.textContent).toBe('اضغط Enter للبحث في الويب · Google');
  });
});

describe('the right-click menu on stored options that are not well formed', () => {
  it('offers the default engines when the options are missing or hold no list', () => {
    for (const options of [undefined, null, {}, { shown: 'google' }]) {
      const items = searchMenu(
        { options, t: (key: string) => key } as unknown as Parameters<typeof searchMenu>[0],
        { store: { read: () => undefined, write: vi.fn() } } as unknown as Parameters<typeof searchMenu>[1],
      );
      const radio = items[0];
      expect(radio?.type === 'radio' ? radio.choices.map((choice) => choice.value) : []).toEqual([...DEFAULT_SHOWN]);
    }
  });
});
