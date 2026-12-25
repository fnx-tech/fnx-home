import { type BrowserType, detectBrowser } from '@fenix/ui';
import { HOME_ADDRESS } from '../set-home/homeBrowser';
import type { StoreKind } from '../set-home/storeLinks';
import type { PagesWord } from './words';

export { HOME_ADDRESS };

/** The browsers the homepage page has steps for, in the order they are listed. */
export const GUIDE_BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'samsung'] as const;
export type GuideBrowser = (typeof GUIDE_BROWSERS)[number];

/** The browsers the extension is made for, on a computer. Each is also the name of its store link. */
export const EXTENSION_BROWSERS = ['chrome', 'edge', 'firefox'] as const satisfies readonly GuideBrowser[] & readonly StoreKind[];
export type ExtensionBrowser = (typeof EXTENSION_BROWSERS)[number];

export const isExtensionBrowser = (value: string | null): value is ExtensionBrowser => EXTENSION_BROWSERS.some((one) => one === value);
export const isGuideBrowser = (value: string): value is GuideBrowser => GUIDE_BROWSERS.some((one) => one === value);

/** Fenix's kinds of browser read as the six with steps; any other (Brave, an unknown one) has none of its own. */
const GUIDE_OF: Partial<Record<BrowserType, GuideBrowser>> = {
  chromium: 'chrome',
  mobile_chromium: 'chrome',
  chrome_ios: 'chrome',
  edge: 'edge',
  edge_mobile: 'edge',
  edge_ios: 'edge',
  firefox: 'firefox',
  firefox_android: 'firefox',
  firefox_ios: 'firefox',
  safari: 'safari',
  mobile_safari: 'safari',
  ipad_safari: 'safari',
  opera: 'opera',
  samsung: 'samsung',
};

/** The kinds of browser the extension can be installed in: Chrome, Edge and Firefox on a computer. */
const EXTENSION_OF: Partial<Record<BrowserType, ExtensionBrowser>> = { chromium: 'chrome', edge: 'edge', firefox: 'firefox' };

/** The system of each kind of browser that has no homepage setting; it gets the "add to home screen" step of that system. */
const HOME_SCREEN_OF: Partial<Record<BrowserType, HomeScreenSystem>> = {
  mobile_safari: 'ios',
  ipad_safari: 'ios',
  firefox_ios: 'ios',
  edge_ios: 'ios',
  chrome_ios: 'ios',
  firefox_android: 'android',
  edge_mobile: 'android',
};

/** The kinds of browser that exist only on a phone (a tablet's, the iPad's, is not one). */
const ON_PHONE: ReadonlySet<BrowserType> = new Set<BrowserType>([
  'mobile_chromium',
  'chrome_ios',
  'edge_mobile',
  'edge_ios',
  'firefox_android',
  'firefox_ios',
  'mobile_safari',
  'samsung',
]);

export type HomeScreenSystem = 'android' | 'ios';

export interface VisitorBrowser {
  /** The one of the six with steps; null for any other (Brave, an unknown one). */
  guide: GuideBrowser | null;
  /** The browser the extension installs in; null on a phone and in any browser without one. */
  extension: ExtensionBrowser | null;
  /** Set where the browser has no homepage setting: the system whose "add to home screen" step the page shows instead. */
  homeScreen: HomeScreenSystem | null;
  /** True for a browser that exists only on a phone, so the extension page can say so. */
  phone: boolean;
}

export const visitorBrowserOf = (type: BrowserType): VisitorBrowser => ({
  guide: GUIDE_OF[type] ?? null,
  extension: EXTENSION_OF[type] ?? null,
  homeScreen: HOME_SCREEN_OF[type] ?? null,
  phone: ON_PHONE.has(type),
});

/** The visitor's browser from Fenix's `detectBrowser`; tests pass `type`. Reads `navigator`: call it in render of a client-only page. */
export const readVisitorBrowser = (type?: BrowserType): VisitorBrowser => visitorBrowserOf(type ?? detectBrowser().type);

export const BROWSER_NAME: Record<GuideBrowser, PagesWord> = {
  chrome: 'pages.browser.chrome',
  edge: 'pages.browser.edge',
  firefox: 'pages.browser.firefox',
  safari: 'pages.browser.safari',
  opera: 'pages.browser.opera',
  samsung: 'pages.browser.samsung',
};

interface HomeGuide {
  steps: readonly PagesWord[];
  /** A second list for the browser on a phone, under its own heading. */
  phone?: readonly PagesWord[];
  /** A line under the steps that is not a step. */
  note?: PagesWord;
}

/** Each browser's steps for setting the homepage; the menu names are the ones its help pages print. */
export const HOME_GUIDE: Record<GuideBrowser, HomeGuide> = {
  chrome: {
    steps: ['pages.home.chrome.1', 'pages.home.chrome.2', 'pages.home.chrome.3', 'pages.home.chrome.4'],
    phone: ['pages.home.chrome.phone.1', 'pages.home.chrome.phone.2', 'pages.home.chrome.phone.3'],
  },
  edge: { steps: ['pages.home.edge.1', 'pages.home.edge.2', 'pages.home.edge.3', 'pages.home.edge.4'] },
  firefox: { steps: ['pages.home.firefox.1', 'pages.home.firefox.2', 'pages.home.firefox.3', 'pages.home.firefox.4'] },
  safari: { steps: ['pages.home.safari.1', 'pages.home.safari.2', 'pages.home.safari.3'], note: 'pages.home.safari.note' },
  opera: { steps: ['pages.home.opera.1', 'pages.home.opera.2', 'pages.home.opera.3'] },
  samsung: { steps: ['pages.home.samsung.1', 'pages.home.samsung.2', 'pages.home.samsung.3'] },
};

/** The one step of a browser with no homepage setting: what every browser of that system shares for adding the page to the home screen. */
export const HOME_SCREEN_STEPS: Record<HomeScreenSystem, readonly PagesWord[]> = {
  android: ['pages.home.screen.android'],
  ios: ['pages.home.screen.ios'],
};

interface ExtensionGuide {
  store: PagesWord;
  steps: readonly PagesWord[];
}

export const EXTENSION_GUIDE: Record<ExtensionBrowser, ExtensionGuide> = {
  chrome: { store: 'pages.ext.store.chrome', steps: ['pages.ext.chrome.1', 'pages.ext.chrome.2', 'pages.ext.chrome.3'] },
  edge: { store: 'pages.ext.store.edge', steps: ['pages.ext.edge.1', 'pages.ext.edge.2', 'pages.ext.edge.3'] },
  firefox: { store: 'pages.ext.store.firefox', steps: ['pages.ext.firefox.1', 'pages.ext.firefox.2', 'pages.ext.firefox.3'] },
};

/** Why fnx.tools should open first, the same on both pages, in the owner's order. */
export const REASONS: readonly PagesWord[] = [
  'pages.reason.sites',
  'pages.reason.search',
  'pages.reason.glance',
  'pages.reason.prices',
  'pages.reason.tools',
  'pages.reason.look',
];

/** What only the extension gives, shown under `REASONS` on the extension's page. */
export const EXTENSION_EXTRAS: readonly PagesWord[] = ['pages.ext.extra.tabs', 'pages.ext.extra.bookmarks', 'pages.ext.extra.install'];
