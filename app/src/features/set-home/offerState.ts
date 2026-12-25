/** What the visitor did with the homepage offer. */
export const OFFER_KEY = 'home.offer';
export const OFFER_VERSION = 1;

/** "Not now" hides the offer this long (plan C8). */
export const OFFER_PAUSE_MS = 30 * 24 * 60 * 60_000;

export interface HomeOfferState {
  /** Milliseconds since the epoch: the offer stays hidden until then ("Not now"). */
  hiddenUntil?: number;
  /** The visitor said they set it, so the offer never comes back. */
  done?: boolean;
  /** The app was opened from the address on the homepage page, so fnx.tools is this browser's homepage. Always kept with `done`. */
  homepage?: boolean;
}

/** True when the page was opened at the marked address (`?home=1`); `search` is `location.search`. */
export function isHomepageVisit(search: string): boolean {
  return new URLSearchParams(search).get('home') === '1';
}

/** The state after "Not now": paused for 30 days from `at`, unless the offer is already answered for good. */
export function pausedState(current: HomeOfferState | undefined, at: number): HomeOfferState {
  return current?.done ? current : { hiddenUntil: at + OFFER_PAUSE_MS };
}

/** True while the offer must not show: the visitor said it is done, or is inside the 30 days after "Not now". */
export function isOfferHidden(state: HomeOfferState | undefined, now: number): boolean {
  if (!state) return false;
  return state.done === true || (typeof state.hiddenUntil === 'number' && now < state.hiddenUntil);
}
