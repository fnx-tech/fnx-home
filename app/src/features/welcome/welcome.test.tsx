import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolsView } from '../../cards/tools/ToolsView';
import toolsCardEn from '../../cards/tools/words/en.json';
import type { StoreKind } from '../../platform/extension/storeLinks';
import type { Language } from '../../platform/language/languages';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { FAVORITES_KEY, FAVORITES_VERSION, resolveFavorites } from '../../platform/tools/favorites';
import { RECOMMENDED_TOOL_IDS, recommendedToolIds } from '../../platform/tools/recommended';
import { listTools } from '../../platform/tools/tools';
import { HomePage } from '../home/HomePage';
import pagesAr from '../pages/words/ar.json';
import pagesEn from '../pages/words/en.json';
import { type BrowserFacts, extensionInStore } from './browserFacts';
import { WelcomeGate } from './WelcomeGate';
import { WelcomeSettings } from './WelcomeSettings';
import { WELCOME_DONE_KEY, WELCOME_DONE_VERSION } from './welcomeState';
import ar from './words/ar.json';
import en from './words/en.json';

// the first lazy import in a run is transformed on demand, which can take a few seconds
const SLOW = { timeout: 8000 };
const tools = listTools();
const RECOMMENDED = recommendedToolIds(tools);

const CHROME: BrowserFacts = { name: 'Google Chrome', hasExtension: true };
const SAFARI: BrowserFacts = { name: 'Safari', hasExtension: false };
const CHROME_STORE: BrowserFacts = { name: 'Google Chrome', hasExtension: true, store: 'chrome' };
const CHROME_LINK = { chrome: 'https://chromewebstore.google.com/detail/fnx' };

function setup(
  language: Language = 'en',
  seed?: (store: DeviceStore) => void,
  browser: BrowserFacts = CHROME,
  storeLinks: Readonly<Partial<Record<StoreKind, string>>> = {},
) {
  const store = createDeviceStore(createMemoryBackend());
  seed?.(store);
  const setLanguage = vi.fn();
  const view = (lang: Language = language) => (
    <FenixAppProvider brand="fenix" style="soft">
      <TooltipProvider>
        <WelcomeGate language={lang} setLanguage={setLanguage} store={store} browser={browser} storeLinks={storeLinks} />
        <WelcomeSettings language={lang} store={store} />
      </TooltipProvider>
    </FenixAppProvider>
  );
  render(view());
  return {
    store,
    setLanguage,
    favorites: () => store.read<string[]>(FAVORITES_KEY, { version: FAVORITES_VERSION }),
    done: () => store.read<true>(WELCOME_DONE_KEY, { version: WELCOME_DONE_VERSION }),
  };
}

const next = (times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole('button', { name: /next/i }));
};

afterEach(cleanup);

describe('the recommended set', () => {
  it('names only tools that exist, and is not empty', () => {
    expect(RECOMMENDED_TOOL_IDS.length).toBeGreaterThan(0);
    expect(RECOMMENDED).toEqual([...RECOMMENDED_TOOL_IDS]);
  });

  it('falls back to the first tools when every recommended one is gone', () => {
    const others = tools.filter((tool) => !RECOMMENDED_TOOL_IDS.includes(tool.id));
    expect(recommendedToolIds(others)).toHaveLength(3);
    expect(recommendedToolIds(others)).toEqual(others.slice(0, 3).map((tool) => tool.id));
  });
});

describe('the starred tools', () => {
  it('are never empty: nothing stored, junk, or only unknown ids give the recommended set', () => {
    expect(resolveFavorites(undefined, tools)).toEqual(RECOMMENDED);
    expect(resolveFavorites([], tools)).toEqual(RECOMMENDED);
    expect(resolveFavorites('squoosh', tools)).toEqual(RECOMMENDED);
    expect(resolveFavorites(['gone', 7], tools)).toEqual(RECOMMENDED);
  });

  it("keep the visitor's tools once, in their order, without the ones that no longer exist", () => {
    expect(resolveFavorites(['svgomg', 'gone', 'cyberchef', 'svgomg'], tools)).toEqual(['svgomg', 'cyberchef']);
  });
});

describe('the welcome', () => {
  it("opens on a first visit, in the visitor's language", async () => {
    setup('ar');
    expect(await screen.findByText(ar['welcome.intro.title'], {}, SLOW)).toBeInTheDocument();
    expect(screen.getByText(ar['welcome.intro.lead'])).toBeInTheDocument();
  });

  it('does not open once it has been done', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write(WELCOME_DONE_KEY, true, WELCOME_DONE_VERSION);
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <WelcomeGate language="en" setLanguage={() => undefined} store={store} />
      </FenixAppProvider>,
    );
    expect(screen.queryByText(en['welcome.intro.title'])).toBeNull();
  });

  it('draws each of the five pages with its own question', async () => {
    setup();
    for (const [index, key] of (['intro', 'language', 'tools', 'custom', 'finish'] as const).entries()) {
      if (index > 0) next();
      expect(await screen.findByRole('heading', { name: en[`welcome.${key}.title`] }, SLOW)).toBeInTheDocument();
    }
  });

  it('is a modal dialog named by the page title, and it follows the title to the next page', async () => {
    setup();
    const dialog = await screen.findByRole('dialog', { name: en['welcome.intro.title'] }, SLOW);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    next();
    expect(screen.getByRole('dialog', { name: en['welcome.language.title'] })).toBeInTheDocument();
  });

  it('goes back a page with Back', async () => {
    setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next();
    expect(screen.getByRole('heading', { name: en['welcome.language.title'] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByRole('heading', { name: en['welcome.intro.title'] })).toBeInTheDocument();
  });

  it.each([0, 1, 2, 3])("Don't show again on page %i gives the recommended set and keeps the welcome done", async (advances) => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(advances);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.never'] }));
    expect(world.favorites()).toEqual(RECOMMENDED);
    expect(world.done()).toBe(true);
    expect(screen.queryByText(en['welcome.intro.title'])).toBeNull();
  });

  it.each([0, 1, 2, 3])('Later on page %i hides the welcome and saves nothing', async (advances) => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(advances);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.later'] }));
    expect(screen.queryByText(en['welcome.intro.title'])).toBeNull();
    expect(world.favorites()).toBeUndefined();
    expect(world.done()).toBeUndefined();
  });

  it('shows the welcome again when the page is opened again after Later', async () => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.later'] }));
    expect(screen.queryByText(en['welcome.intro.title'])).toBeNull();
    cleanup();
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <WelcomeGate language="en" setLanguage={vi.fn()} store={world.store} browser={CHROME} />
        </TooltipProvider>
      </FenixAppProvider>,
    );
    expect(await screen.findByText(en['welcome.intro.title'], {}, SLOW)).toBeInTheDocument();
  });

  it("has neither Later nor Don't show again on the last page, only Start", async () => {
    setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    expect(screen.queryByRole('button', { name: en['welcome.later'] })).toBeNull();
    expect(screen.queryByRole('button', { name: en['welcome.never'] })).toBeNull();
    expect(screen.getByRole('button', { name: en['welcome.start'] })).toBeInTheDocument();
  });

  it('offers the languages and passes the pick on', async () => {
    const world = setup('en');
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next();
    fireEvent.click(screen.getByRole('radio', { name: /العربية/ }));
    expect(world.setLanguage).toHaveBeenCalledWith('ar');
  });

  it('keeps the tools the visitor ticks from the interests they pick', async () => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(2);
    // start from the recommended set's interests, then keep only Images and media
    for (const name of ['Documents', 'Developers', 'Diagrams']) fireEvent.click(screen.getByRole('button', { name }));
    const imageTools = tools.filter((tool) => tool.category === 'images');
    expect(screen.queryByRole('checkbox', { name: /BentoPDF/ })).toBeNull();
    for (const tool of imageTools) expect(screen.getByRole('checkbox', { name: new RegExp(tool.name.en) })).toBeInTheDocument();
    // Squoosh is on from the recommended set; swap it for miniPaint
    fireEvent.click(screen.getByRole('checkbox', { name: /Squoosh/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /miniPaint/ }));
    next(2);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.start'] }));
    expect(world.favorites()).toEqual(['minipaint']);
    expect(world.done()).toBe(true);
  });

  it('never ends with an empty set: finishing with nothing ticked keeps the recommended set', async () => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(2);
    for (const box of screen.getAllByRole('checkbox')) if (box.getAttribute('aria-checked') === 'true') fireEvent.click(box);
    next(2);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.start'] }));
    expect(world.favorites()).toEqual(RECOMMENDED);
  });

  it('counts finishing as "Not now" for the homepage offer, and "Later" as nothing', async () => {
    const world = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.later'] }));
    expect(world.store.read('home.offer', { version: 1 })).toBeUndefined();
    cleanup();
    const again = setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.start'] }));
    const kept = again.store.read<{ hiddenUntil?: number }>('home.offer', { version: 1 });
    expect(kept?.hiddenUntil).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60_000);
  });

  it('shows the tools page in Arabic', async () => {
    setup('ar');
    await screen.findByText(ar['welcome.intro.title'], {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    fireEvent.click(screen.getByRole('button', { name: 'التالي' }));
    expect(screen.getByRole('heading', { name: ar['welcome.tools.title'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ar['welcome.category.documents'] })).toBeInTheDocument();
  });

  it('points to the four things that can be customised', async () => {
    setup();
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(3);
    for (const key of ['cards', 'layout', 'style', 'background'] as const) {
      expect(screen.getByText(en[`welcome.custom.${key}`])).toBeInTheDocument();
    }
  });

  it('has every English word in Arabic too', () => {
    expect(Object.keys(ar).toSorted()).toEqual(Object.keys(en).toSorted());
  });
});

describe('the last page', () => {
  it('links to the extension page and the homepage page where the browser has an extension', async () => {
    setup('en', undefined, CHROME);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    expect(screen.getByRole('link', { name: en['welcome.finish.extension.go'] })).toHaveAttribute('href', '/extension');
    expect(screen.getByRole('link', { name: en['welcome.finish.home.go'] })).toHaveAttribute('href', '/make-home');
  });

  it("lists the extension's three extras, the same words as its page, and none of the old four", async () => {
    setup('en', undefined, CHROME);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    for (const key of ['tabs', 'bookmarks', 'install'] as const) {
      expect(screen.getByText(en[`welcome.finish.extension.${key}`])).toBeInTheDocument();
      expect(en[`welcome.finish.extension.${key}`]).toBe(pagesEn[`pages.ext.extra.${key}`]);
      expect(ar[`welcome.finish.extension.${key}`]).toBe(pagesAr[`pages.ext.extra.${key}`]);
    }
    for (const old of ['a1', 'a2', 'a3', 'a4']) {
      expect(en).not.toHaveProperty(`welcome.finish.extension.${old}`);
      expect(ar).not.toHaveProperty(`welcome.finish.extension.${old}`);
    }
  });

  const comesBefore = (first: HTMLElement, second: HTMLElement) =>
    (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it('puts the homepage first while the extension is in no store', async () => {
    setup('en', undefined, CHROME_STORE);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    const home = screen.getByRole('link', { name: en['welcome.finish.home.go'] });
    const extension = screen.getByRole('link', { name: en['welcome.finish.extension.go'] });
    expect(comesBefore(home, extension)).toBe(true);
  });

  it("puts the extension first again once its store has a link for the visitor's browser", async () => {
    setup('en', undefined, CHROME_STORE, CHROME_LINK);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    const home = screen.getByRole('link', { name: en['welcome.finish.home.go'] });
    const extension = screen.getByRole('link', { name: en['welcome.finish.extension.go'] });
    expect(comesBefore(extension, home)).toBe(true);
  });

  it("keeps the homepage first when only another browser's store has a link", async () => {
    setup('en', undefined, CHROME_STORE, { firefox: 'https://addons.mozilla.org/firefox/addon/fnx' });
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    const home = screen.getByRole('link', { name: en['welcome.finish.home.go'] });
    const extension = screen.getByRole('link', { name: en['welcome.finish.extension.go'] });
    expect(comesBefore(home, extension)).toBe(true);
  });

  it('sets the two choices in two equal columns from md up, one column below', async () => {
    setup('en', undefined, CHROME_STORE);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    const grid = screen.getByRole('link', { name: en['welcome.finish.home.go'] }).closest('.grid');
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('md:grid-cols-2');
    expect(grid?.innerHTML).not.toContain('col-span');
  });

  it('offers only the homepage page where no extension is published for the browser', async () => {
    setup('en', undefined, SAFARI);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(4);
    expect(screen.queryByRole('link', { name: en['welcome.finish.extension.go'] })).toBeNull();
    expect(screen.getByRole('link', { name: en['welcome.finish.home.go'] })).toHaveAttribute('href', '/make-home');
    expect(screen.getByText(en['welcome.finish.lead.one'])).toBeInTheDocument();
  });
});

describe('the extension in a store', () => {
  it("is true only once the store of the visitor's browser has a link", () => {
    expect(extensionInStore(CHROME_STORE, {})).toBe(false);
    expect(extensionInStore(CHROME_STORE, CHROME_LINK)).toBe(true);
    expect(extensionInStore(CHROME_STORE, { chrome: '' })).toBe(false);
    expect(extensionInStore(CHROME_STORE, { edge: 'https://microsoftedge.microsoft.com/addons/detail/fnx' })).toBe(false);
    expect(extensionInStore(SAFARI, CHROME_LINK)).toBe(false);
  });
});

describe('the welcome window', () => {
  it('keeps one height on every page: it fills a bounded column and the card takes the rest, so only the page inside scrolls', async () => {
    setup();
    for (let page = 0; page < 5; page++) {
      if (page > 0) next();
      const dialog = await screen.findByRole('dialog', {}, SLOW);
      expect(dialog.className).toContain('flex-1');
      expect(dialog.className).toContain('md:max-h-160');
      expect(screen.getByRole('region', { name: en['welcome.title'] }).className).toContain('flex-1');
    }
  });
});

describe('the welcome window keyboard', () => {
  it('puts focus on the window when it opens, so nothing looks pressed', async () => {
    setup();
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it('keeps Tab and Shift+Tab inside the window', async () => {
    setup();
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    await waitFor(() => expect(dialog).toHaveFocus());
    const later = screen.getByRole('button', { name: 'Later' });
    later.focus();
    expect(fireEvent.keyDown(later, { key: 'Tab' })).toBe(true);
    const stops = [...dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])')];
    const last = stops[stops.length - 1];
    last?.focus();
    expect(fireEvent.keyDown(last ?? dialog, { key: 'Tab' })).toBe(false);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(stops[0]);
    expect(fireEvent.keyDown(stops[0] ?? dialog, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);
  });

  it('draws no main of its own, because the page behind it draws the one main', async () => {
    setup();
    await screen.findByRole('dialog', {}, SLOW);
    expect(document.querySelectorAll('main')).toHaveLength(0);
  });

  it('closes for this page view on Escape, like "Later", and saves nothing', async () => {
    const { done } = setup();
    await screen.findByRole('dialog', {}, SLOW);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(done()).toBeUndefined();
  });

  it('leaves Escape to a dropdown that is open inside the window', async () => {
    setup();
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    const opener = document.createElement('button');
    opener.setAttribute('aria-expanded', 'true');
    dialog.appendChild(opener);
    fireEvent.keyDown(opener, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    opener.remove();
  });

  it('ignores an Escape that something else already handled', async () => {
    setup();
    await screen.findByRole('dialog', {}, SLOW);
    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    handled.preventDefault();
    document.dispatchEvent(handled);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('moves focus to a control on the page when it closes', async () => {
    setup();
    await screen.findByRole('dialog', {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.later'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe('the home behind the welcome', () => {
  function home(done: boolean) {
    const store = createDeviceStore(createMemoryBackend());
    if (done) store.write(WELCOME_DONE_KEY, true, WELCOME_DONE_VERSION);
    store.write('home.offer', { done: true }, 1);
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <DeviceCapabilitiesProvider>
          <TooltipProvider>
            <HomePage folders={[]} store={store} preferred={['en']} />
          </TooltipProvider>
        </DeviceCapabilitiesProvider>
      </FenixAppProvider>,
    );
  }

  it('leaves the edit and settings buttons inert while the welcome is open', async () => {
    home(false);
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    expect(screen.getByRole('button', { name: 'Edit layout' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled();
  });

  it('closes the settings sheet when the welcome is run again from it', async () => {
    home(true);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const sheet = await screen.findByRole('dialog', {}, SLOW);
    fireEvent.click(await within(sheet).findByRole('button', { name: en['welcome.settings.run'] }, SLOW));
    expect(await screen.findByText(en['welcome.intro.title'], {}, SLOW)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull());
  });

  it('works them again once the welcome is done', () => {
    home(true);
    expect(screen.getByRole('button', { name: 'Edit layout' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeEnabled();
  });
});

describe('running the step again from the settings', () => {
  function rerun(stars: string[]) {
    return setup('en', (store) => {
      store.write(FAVORITES_KEY, stars, FAVORITES_VERSION);
      store.write(WELCOME_DONE_KEY, true, WELCOME_DONE_VERSION);
    });
  }

  it('opens the step again and keeps the stars when it is dismissed for good', async () => {
    const world = rerun(['svgomg', 'cyberchef']);
    expect(screen.queryByText(en['welcome.intro.title'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['welcome.settings.run'] }));
    expect(await screen.findByText(en['welcome.intro.title'], {}, SLOW)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en['welcome.never'] }));
    expect(world.favorites()).toEqual(['svgomg', 'cyberchef']);
    expect(world.done()).toBe(true);
  });

  it('starts from the stars, so finishing without a change keeps them', async () => {
    const world = rerun(['svgomg', 'cyberchef']);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.settings.run'] }));
    await screen.findByText(en['welcome.intro.title'], {}, SLOW);
    next(2);
    expect(screen.getByRole('checkbox', { name: /SVGOMG/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /CyberChef/ })).toHaveAttribute('aria-checked', 'true');
    next(2);
    fireEvent.click(screen.getByRole('button', { name: en['welcome.start'] }));
    // the same stars, now in the tools list's order
    expect(world.favorites()?.toSorted()).toEqual(['cyberchef', 'svgomg']);
  });
});

describe('the Tools card lists starred tools first', () => {
  function card(favorites: string[]) {
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <TooltipProvider>
          <ToolsView
            t={(key) => toolsCardEn[key as keyof typeof toolsCardEn] ?? key}
            language="en"
            w={12}
            h={1}
            tools={tools}
            favorites={favorites}
          />
        </TooltipProvider>
      </FenixAppProvider>,
    );
  }

  it('puts the starred tool first in its category', async () => {
    card(['svgomg']);
    fireEvent.click(screen.getByRole('button', { name: 'Images and media' }));
    const dialog = await screen.findByRole('dialog');
    const names = within(dialog)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names[0]).toMatch(/^SVGOMG/);
    expect(names).toHaveLength(tools.filter((tool) => tool.category === 'images').length);
  });

  it("puts a starred tool's category first on the shelf", () => {
    card(['cyberchef']);
    const first = screen.getAllByRole('button')[0];
    expect(first).toHaveTextContent('Security');
  });
});
