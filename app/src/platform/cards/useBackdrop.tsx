import { FenixAppProvider, useFenixBrand, useFenixStyle } from '@fenix/ui';
import { type ReactNode, useSyncExternalStore } from 'react';

/** How the page's background reads behind text: dark or light. Unknown when it could not be measured (a picture from another site that does not allow it). */
export type BackdropTone = 'dark' | 'light';

export interface Backdrop {
  tone: BackdropTone | undefined;
  /** True while the page uses Fenix's dark theme. */
  pageDark: boolean;
}

/**
 * What text drawn straight on the background needs. `none`: the page's own tokens already suit it. `dark`: a light page on
 * a dark background; the text sits in a nested Fenix dark theme, with the halo in that theme's background colour. `halo`: a dark page on a light background, or a tone that
 * could not be measured; Fenix has no light theme inside a dark page, so the text keeps its tokens and gets a soft halo in
 * the page's own background colour.
 */
export type BackdropFit = 'none' | 'dark' | 'halo';

export function backdropFit({ tone, pageDark }: Backdrop): BackdropFit {
  if (tone === undefined) return 'halo';
  if (tone === 'dark') return pageDark ? 'none' : 'dark';
  return pageDark ? 'halo' : 'none';
}

/** The attribute on the root element that carries the tone, for CSS and for anyone reading the page. */
export const BACKDROP_TONE_ATTRIBUTE = 'data-backdrop-tone';

// Until the background says anything the page is taken to match it, so nothing changes (a preview, a test).
const MATCHING: Backdrop = { tone: 'light', pageDark: false };
let current = MATCHING;
const listeners = new Set<() => void>();

/** Called by the page background (src/looks/background) whenever its tone or the colour mode changes. */
export function publishBackdrop(next: Backdrop): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (next.tone) root.setAttribute(BACKDROP_TONE_ATTRIBUTE, next.tone);
    else root.removeAttribute(BACKDROP_TONE_ATTRIBUTE);
  }
  if (next.tone === current.tone && next.pageDark === current.pageDark) return;
  current = next;
  for (const listener of listeners) listener();
}

/** Forgets the published backdrop (the page background unmounted, or a test ends). */
export function resetBackdrop(): void {
  current = MATCHING;
  if (typeof document !== 'undefined') document.documentElement.removeAttribute(BACKDROP_TONE_ATTRIBUTE);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The page background's tone and the colour mode, as last published. */
export function useBackdrop(): Backdrop {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => MATCHING,
  );
}

/** The halo: two soft shadows in the page's background token, behind text and drawn parts. No fill: the surface stays see-through. */
const HALO =
  'contents [text-shadow:0_0_calc(var(--spacing)*0.5)_rgb(var(--background)),0_0_calc(var(--spacing)*2)_rgb(var(--background)/0.85)] [&_svg]:[filter:drop-shadow(0_0_calc(var(--spacing)*0.375)_rgb(var(--background)))]';

/** The plate under text drawn on the page background: Fenix's card colour with its alpha and its look's backdrop blur, so it follows the mode and the look. */
export const PLATE = 'rounded-cards-lg bg-cards-surface backdrop-cards';

/** The plate for a card's content: it fills the card and keeps the content centred as a direct child of the card face would be. */
const CARD_PLATE = 'flex size-full items-center';

/**
 * Wraps what is drawn straight on the page background (a Transparent card, or a card's text with no fill under it) so
 * it stays readable whatever the background: a plate of the page's card colour and blur sits under it, and the tone the
 * background publishes picks Fenix's dark theme or a halo (`backdropFit`), but only for content with no plate: a plate takes the page's mode and tone-independent tokens, so every plate looks alike on every visit. `plate` is the plate's own layout classes
 * (default: fill the parent); `false` draws no plate, so the content stays see-through with only the tone fit. Takes no room itself: the fit wrappers are `display: contents`.
 */
export function OnBackdrop({ children, plate = CARD_PLATE }: { children: ReactNode; plate?: string | false }) {
  const backdrop = useBackdrop();
  // A plate is Fenix's card colour in the page's mode, the same as every Fenix Card, so what sits on it needs no fit; only content with no plate follows the tone.
  const fit = plate === false ? backdropFit(backdrop) : 'none';
  const brand = useFenixBrand();
  const style = useFenixStyle();
  const plated =
    plate === false ? (
      children
    ) : (
      <div className={`${PLATE} ${plate}`} data-backdrop-plate="">
        {children}
      </div>
    );
  if (fit === 'none') return plated;
  if (fit === 'halo')
    return (
      <div className={HALO} data-backdrop-fit="halo">
        {plated}
      </div>
    );
  // A nested provider under `.dark` takes Fenix's dark tokens for the brand and style in use; the inner div sets the text colour, which is inherited.
  // The tone is one reading for the whole background, and a sky lightens towards its horizon, so the light text also takes the halo, here in the dark background colour.
  return (
    <div className="dark contents" data-backdrop-fit="dark">
      <FenixAppProvider brand={brand} style={style}>
        <div className="contents text-text">
          <div className={HALO}>{plated}</div>
        </div>
      </FenixAppProvider>
    </div>
  );
}
