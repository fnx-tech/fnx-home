import type { AnchorLayout } from '@fenix/ui/anchor-grid';
import { Suspense, useState } from 'react';
import { LoadBoundary, lazyScreen } from '../../platform/cards/LoadBoundary';
import { isMarkedByExtension } from '../../platform/extension/bridge';
import { useLanguage } from '../../platform/language/useLanguage';
import { usePageHead } from '../../platform/pageHead/usePageHead';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { GRID_VERSION, LAYOUT_KEY } from '../home/defaultLayout';
import { type HomeOfferState, isHomepageVisit, OFFER_KEY, OFFER_VERSION } from '../set-home/offerState';
import { useWelcomeDone } from '../welcome/useWelcomeDone';
import { isArranged } from './arranged';

// Each visitor downloads only the page it is shown: the home (its cards, settings and welcome) or the visitor page.
const HomePage = lazyScreen(() => import('../home/HomePage').then((m) => m.HomePage));
const VisitorPage = lazyScreen(() => import('./VisitorPage').then((m) => m.VisitorPage));

export interface StartPageProps {
  /** Defaults to the app's store; tests pass one on the memory backend. */
  store?: DeviceStore;
  /** The browser's preferred languages, for a first visit; tests pass them. */
  preferred?: readonly string[];
  /** Defaults to the page's address; tests pass one. */
  search?: string;
}

/**
 * What `/` shows. The visitor page only when all three hold: the extension is not installed, the page was never opened at the
 * marked address (`?home=1`), and the visitor has not arranged a page (a saved layout other than the default, or the welcome
 * finished). Any other case is the full home. All three are known before anything is drawn, so nobody waits and the page never
 * swaps from one to the other.
 */
export function StartPage({ store, preferred, search = window.location.search }: StartPageProps) {
  const { t, language } = useLanguage({ store, preferred });
  usePageHead({ path: '/', title: t('site.title'), description: t('site.description') });
  const offer = useStoredValue<HomeOfferState>(OFFER_KEY, { version: OFFER_VERSION, store });
  const layout = useStoredValue<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION, store });
  const { done: welcomeDone } = useWelcomeDone(store);
  const [hasExtension] = useState(isMarkedByExtension);
  // Until the page's code has loaded there is no h1; this one stands in for it and is replaced, so the page never has none or two.
  const title = <h1 className="sr-only">{t('site.name')}</h1>;
  const home = (
    <LoadBoundary language={language}>
      <Suspense fallback={title}>
        <HomePage store={store} preferred={preferred} />
      </Suspense>
    </LoadBoundary>
  );

  const marked = isHomepageVisit(search) || offer.value?.homepage === true;
  if (marked || welcomeDone || hasExtension || isArranged(layout.value)) return home;
  return (
    <LoadBoundary language={language}>
      <Suspense fallback={title}>
        <VisitorPage store={store} preferred={preferred} />
      </Suspense>
    </LoadBoundary>
  );
}
