import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { type HomeOfferState, OFFER_KEY, OFFER_VERSION, pausedState } from './offerState';

/** Gives "Not now" without the offer: the welcome calls it when it ends, so the offer does not open right after it. */
export function usePauseOffer(store?: DeviceStore): () => void {
  const { setValue } = useStoredValue<HomeOfferState>(OFFER_KEY, { version: OFFER_VERSION, store });
  return () => {
    setValue((current) => pausedState(current, Date.now()));
  };
}
