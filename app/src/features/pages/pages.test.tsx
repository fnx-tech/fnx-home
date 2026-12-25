import { type BrowserType, DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { HOME_ADDRESS } from '../set-home/homeBrowser';
import { EXTENSION_EXTRAS, GUIDE_BROWSERS, HOME_GUIDE, HOME_SCREEN_STEPS, REASONS, visitorBrowserOf } from './browsers';
import { ExtensionPage } from './ExtensionPage';
import { MakeHomePage } from './MakeHomePage';
import { orderedBrowsers } from './orderedBrowsers';
import ar from './words/ar.json';
import en from './words/en.json';

const CHROME_DESKTOP: BrowserType = 'chromium';
const SAFARI_PHONE: BrowserType = 'mobile_safari';
const FIREFOX_PHONE: BrowserType = 'firefox_android';

function shell(children: React.ReactNode) {
  return (
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>{children}</TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}

const store = () => createDeviceStore(createMemoryBackend());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the words', () => {
  it('have every key in English and Arabic', () => {
    expect(Object.keys(ar).toSorted()).toEqual(Object.keys(en).toSorted());
    for (const key of Object.keys(en)) expect(ar[key as keyof typeof ar], key).toBeTruthy();
  });

  it('name the six reasons, the three extras and the steps of every browser', () => {
    expect(REASONS).toHaveLength(6);
    expect(EXTENSION_EXTRAS).toHaveLength(3);
    for (const browser of GUIDE_BROWSERS) expect(HOME_GUIDE[browser].steps.length).toBeGreaterThan(0);
    for (const key of [...REASONS, ...EXTENSION_EXTRAS, ...HOME_SCREEN_STEPS.android, ...HOME_SCREEN_STEPS.ios])
      expect(en[key], key).toBeTruthy();
  });
});

describe('the visitor browser', () => {
  it.each<[BrowserType, string | null, string | null, string | null, boolean]>([
    ['chromium', 'chrome', 'chrome', null, false],
    ['edge', 'edge', 'edge', null, false],
    ['firefox', 'firefox', 'firefox', null, false],
    ['safari', 'safari', null, null, false],
    ['mobile_chromium', 'chrome', null, null, true],
    ['chrome_ios', 'chrome', null, 'ios', true],
    ['mobile_safari', 'safari', null, 'ios', true],
    ['ipad_safari', 'safari', null, 'ios', false],
    ['firefox_android', 'firefox', null, 'android', true],
    ['firefox_ios', 'firefox', null, 'ios', true],
    ['edge_mobile', 'edge', null, 'android', true],
    ['edge_ios', 'edge', null, 'ios', true],
    ['samsung', 'samsung', null, null, true],
    ['brave', null, null, null, false],
  ])('reads %s as guide %s, extension %s, home screen %s, phone %s', (type, guide, extension, homeScreen, phone) => {
    expect(visitorBrowserOf(type)).toEqual({ guide, extension, homeScreen, phone });
  });

  it('puts the visitor browser first and keeps the order of the rest', () => {
    expect(orderedBrowsers(['chrome', 'edge', 'firefox'], 'firefox')).toEqual(['firefox', 'chrome', 'edge']);
    expect(orderedBrowsers(['chrome', 'edge', 'firefox'], null)).toEqual(['chrome', 'edge', 'firefox']);
  });
});

describe('/extension', () => {
  it('shows the six reasons and the three extras, and a way back to the homepage', () => {
    render(shell(<ExtensionPage store={store()} browser={CHROME_DESKTOP} />));
    expect(screen.getByRole('heading', { level: 1, name: en['pages.ext.title'] })).toBeInTheDocument();
    for (const key of [...REASONS, ...EXTENSION_EXTRAS]) expect(screen.getByText(en[key])).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: en['pages.ext.extras'] })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['pages.site.name'] })).toHaveAttribute('href', '/');
  });

  it("gives the document its own title, built from the page's own words", () => {
    render(shell(<ExtensionPage store={store()} browser={CHROME_DESKTOP} />));
    expect(document.title).toBe(`${en['pages.ext.title']} | ${en['pages.site.name']}`);
  });

  it('puts the visitor browser first and has no message for it', () => {
    render(shell(<ExtensionPage store={store()} browser="firefox" />));
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      en['pages.browser.firefox'],
      en['pages.browser.chrome'],
      en['pages.browser.edge'],
    ]);
    expect(screen.queryByText(en['pages.ext.none.text'])).toBeNull();
  });

  it('shows "Coming soon" where no store link is published, and the link where it is', () => {
    const { unmount } = render(shell(<ExtensionPage store={store()} browser={CHROME_DESKTOP} links={{}} />));
    expect(screen.getByText(en['pages.ext.soon'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en['pages.ext.store.chrome'] })).toBeDisabled();
    unmount();
    render(shell(<ExtensionPage store={store()} browser={CHROME_DESKTOP} links={{ chrome: 'https://store.test/chrome' }} />));
    expect(screen.getByRole('link', { name: en['pages.ext.store.chrome'] })).toHaveAttribute('href', 'https://store.test/chrome');
    expect(screen.queryByText(en['pages.ext.soon'])).toBeNull();
  });

  it.each([SAFARI_PHONE, FIREFOX_PHONE, 'mobile_chromium' as BrowserType])(
    'tells a visitor on a phone (%s) there is no extension, naming the phone, and points to /make-home',
    (type) => {
      render(shell(<ExtensionPage store={store()} browser={type} />));
      const link = screen.getByRole('link', { name: en['pages.ext.none.go'] });
      expect(link).toHaveAttribute('href', '/make-home');
      expect(screen.getByText(en['pages.ext.none.text'])).toBeInTheDocument();
      expect(screen.getByText('Browsers on phones do not take this extension')).toBeInTheDocument();
      expect(screen.queryByText(/There is no extension for/)).toBeNull();
    },
  );

  it('names the browser in the title for a computer browser that has no extension', () => {
    render(shell(<ExtensionPage store={store()} browser="safari" />));
    expect(screen.getByText('There is no extension for Safari')).toBeInTheDocument();
  });
});

describe('/make-home', () => {
  it('gives the document its own title', () => {
    render(shell(<MakeHomePage store={store()} browser={CHROME_DESKTOP} />));
    expect(document.title).toBe(en['pages.home.title']);
  });

  it('shows the six reasons and none of the extension extras', () => {
    render(shell(<MakeHomePage store={store()} browser={CHROME_DESKTOP} />));
    expect(screen.getByRole('heading', { level: 1, name: en['pages.home.title'] })).toBeInTheDocument();
    for (const key of REASONS) expect(screen.getByText(en[key])).toBeInTheDocument();
    for (const key of EXTENSION_EXTRAS) expect(screen.queryByText(en[key])).toBeNull();
    expect(screen.queryByText(en['pages.ext.extras'])).toBeNull();
    expect(screen.getByRole('link', { name: en['pages.site.name'] })).toHaveAttribute('href', '/');
  });

  it('shows the marked address, and Copy copies it', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(shell(<MakeHomePage store={store()} browser={CHROME_DESKTOP} />));
    expect(HOME_ADDRESS).toBe('https://fnx.tools/?home=1');
    expect(screen.getByDisplayValue(HOME_ADDRESS)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en['pages.home.copy'] }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://fnx.tools/?home=1'));
    expect(await screen.findByRole('button', { name: en['pages.home.copied'] })).toBeInTheDocument();
  });

  it('shows the copy word to screen readers only on a phone, so the whole address fits', () => {
    render(shell(<MakeHomePage store={store()} browser={CHROME_DESKTOP} />));
    expect(screen.getByText(en['pages.home.copy']).className).toContain('max-sm:sr-only');
  });

  it('gives Copy a 44px tap area on a touch screen', () => {
    render(shell(<MakeHomePage store={store()} browser={CHROME_DESKTOP} />));
    expect(screen.getByRole('button', { name: en['pages.home.copy'] }).className).toContain('pointer-coarse:after:size-11');
  });

  it("opens on the visitor browser's steps, first among the tabs", () => {
    render(shell(<MakeHomePage store={store()} browser="firefox" />));
    expect(screen.getAllByRole('tab')[0]).toHaveTextContent(en['pages.browser.firefox']);
    for (const key of HOME_GUIDE.firefox.steps) expect(screen.getByText(en[key])).toBeInTheDocument();
  });

  it.each<[BrowserType, 'android' | 'ios']>([
    [SAFARI_PHONE, 'ios'],
    ['chrome_ios', 'ios'],
    ['firefox_ios', 'ios'],
    ['edge_ios', 'ios'],
    [FIREFOX_PHONE, 'android'],
    ['edge_mobile', 'android'],
  ])('gives %s the Add to Home Screen steps of its own system (%s)', (type, system) => {
    render(shell(<MakeHomePage store={store()} browser={type} />));
    const panel = screen.getByRole('tabpanel');
    const other = system === 'ios' ? 'android' : 'ios';
    for (const key of HOME_SCREEN_STEPS[system]) expect(within(panel).getByText(en[key])).toBeInTheDocument();
    for (const key of HOME_SCREEN_STEPS[other]) expect(within(panel).queryByText(en[key])).toBeNull();
    for (const key of HOME_GUIDE.firefox.steps) expect(screen.queryByText(en[key])).toBeNull();
  });

  it('writes the iOS step with Share and the Android step with the menu', () => {
    expect(en['pages.home.screen.ios']).toMatch(/Share.*Add to Home Screen/);
    expect(en['pages.home.screen.android']).toMatch(/menu.*Add to Home screen/);
    expect(en['pages.home.screen.android']).not.toMatch(/Safari|Share/);
  });

  it('gives a computer browser its homepage steps, not the Add to Home Screen ones', () => {
    render(shell(<MakeHomePage store={store()} browser="safari" />));
    for (const key of HOME_GUIDE.safari.steps) expect(screen.getByText(en[key])).toBeInTheDocument();
  });
});
