import { type BrowserType, detectBrowser } from '@fenix/ui';
import { availableStoreLinks, STORE_LINKS, type StoreKind } from '../../platform/extension/storeLinks';

export interface BrowserFacts {
  /** The browser's own name, as Fenix reports it. */
  name: string;
  /** False where no extension is published for this browser: the last page then offers the homepage only. */
  hasExtension: boolean;
  /** The store the extension for this browser would be listed in; left out where there is none. */
  store?: StoreKind;
}

/** Chrome, Edge and Firefox on a computer, each read as its store's name. */
const STORE_OF: Partial<Record<BrowserType, StoreKind>> = { chromium: 'chrome', edge: 'edge', firefox: 'firefox' };

/** The visitor's browser, from Fenix's `detectBrowser`. Reads `navigator`: call it in render of a client-only page or in an effect. */
export function readBrowserFacts(): BrowserFacts {
  const info = detectBrowser();
  const store = STORE_OF[info.type];
  return store ? { name: info.name, hasExtension: true, store } : { name: info.name, hasExtension: false };
}

/** True once the store of the visitor's browser has a link set; until then the homepage is the first choice. */
export function extensionInStore(browser: BrowserFacts, links: Readonly<Partial<Record<StoreKind, string>>> = STORE_LINKS): boolean {
  return browser.store !== undefined && availableStoreLinks(links).some((link) => link.kind === browser.store);
}
