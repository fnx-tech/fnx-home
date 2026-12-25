import { useEffect } from 'react';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { type HomeOfferState, isHomepageVisit, isOfferHidden, OFFER_KEY, OFFER_VERSION, pausedState } from './offerState';

export interface UseHomeOfferReturn {
  hidden: boolean;
  /** Hides the offer for 30 days. */
  notNow: () => void;
  /** Hides it for good. */
  done: () => void;
}

/** `search` is the page's `location.search`: the marked address (`?home=1`) is kept as the fact that fnx.tools is the homepage, and answers the offer for good. */
export function useHomeOffer(store?: DeviceStore, now: number = Date.now(), search = window.location.search): UseHomeOfferReturn {
  const { value, setValue } = useStoredValue<HomeOfferState>(OFFER_KEY, { version: OFFER_VERSION, store });
  const marked = isHomepageVisit(search);
  const kept = value?.homepage === true;

  useEffect(() => {
    if (marked && !kept) setValue({ done: true, homepage: true });
  }, [marked, kept, setValue]);

  return {
    hidden: marked || isOfferHidden(value, now),
    notNow: () => {
      setValue((current) => pausedState(current, Date.now()));
    },
    done: () => {
      setValue((current) => ({ ...current, done: true }));
    },
  };
}
