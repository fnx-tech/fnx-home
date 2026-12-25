import { Suspense } from 'react';
import { LoadBoundary, lazyScreen } from '../../platform/cards/LoadBoundary';
import { type ExtensionBridge, extensionBridge } from '../../platform/extension/bridge';
import { useExtensionPresent } from '../../platform/extension/useExtensionPresent';
import type { Language } from '../../platform/language/languages';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { type BrowserFacts, readBrowserFacts } from '../welcome/browserFacts';
import { useWelcomeDone } from '../welcome/useWelcomeDone';
import { useHomeOffer } from './useHomeOffer';

// The dialog opens at most once in 30 days, so it loads only when the offer shows.
const HomeOfferDialog = lazyScreen(() => import('./HomeOfferDialog').then((m) => m.HomeOfferDialog));

export interface HomeOfferProps {
  language: Language;
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** Defaults to the visitor's browser. */
  browser?: BrowserFacts;
  /** Defaults to the clock; tests pass a time. */
  now?: number;
  /** Defaults to the page's address; tests pass one. */
  search?: string;
  /** Defaults to the page's own bridge; tests pass a fake. */
  bridge?: ExtensionBridge;
}

/**
 * The offer to set fnx.tools as the homepage (plan C8): the two ways, each a link to its page, with "Not now" (30 days)
 * and "Done" (for good). It waits for `welcome.done`, and the welcome's end counts as "Not now", so it never opens right
 * after the welcome. It is hidden for good once the page was opened at the marked address (`?home=1`), and while the extension is installed.
 */
export function HomeOffer({ language, store, browser, now, search, bridge = extensionBridge }: HomeOfferProps) {
  const { done: welcomeDone } = useWelcomeDone(store);
  const { hidden, notNow, done } = useHomeOffer(store, now, search);
  const extensionPresent = useExtensionPresent(bridge);
  if (!welcomeDone || hidden || extensionPresent !== false) return null;
  return (
    <LoadBoundary language={language} onClose={notNow}>
      <Suspense fallback={null}>
        <HomeOfferDialog language={language} browser={browser ?? readBrowserFacts()} answers={{ done, notNow }} />
      </Suspense>
    </LoadBoundary>
  );
}
