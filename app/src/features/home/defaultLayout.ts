import type { AnchorLayout } from '@fenix/ui/anchor-grid';

// 3: Fenix AnchorGrid (homes: anchors and chains). A new key, so the column layouts saved by CardGrid are left behind.
// 4: `date-time` became `clock` and `shortcuts` became the three favorites strips, so homes saved with the old ids (and chains that name them) start again from the default.
export const LAYOUT_KEY = 'grid.homes';
// 5: Prayer times and Time gap get their homes (chained under tools), so they follow the main column instead of taking its rows.
// 6: the clock is square (2x2) and the weather 4x2, so the top row is 6 squares and fits a phone; older homes start again.
// 7: Prayer times is a single row (6x1) with Time gap beside it; older homes start again.
export const GRID_VERSION = 7;

/**
 * The cards of the approved layout, top to bottom: clock and weather, search, the three favorites strips, tools, then
 * Prayer times with Time gap beside it (both at their small size) under tools.
 * The clock sits at the top centre with weather chained after it; search sits two rows down at the top centre with
 * the AI, Social and Study strips and tools chained under it, one under the other. AnchorGrid works out the places at every width: the 12-wide cards step down
 * to 6 on a phone, and a bigger screen gets more room around the block, never bigger cards.
 * Each home keeps the card's starting size, so a card does not grow to its largest size on its own.
 */
export const DEFAULT_LAYOUT: AnchorLayout = {
  version: 1,
  base: [
    { id: 'clock', anchor: ['top', 'center'], dx: 0, dy: 0, size: { w: 2, h: 2 } },
    { id: 'weather', chain: 'clock', side: 'end', size: { w: 4, h: 2 } },
    { id: 'search', anchor: ['top', 'center'], dx: 0, dy: 2, size: { w: 12, h: 1 } },
    { id: 'favorites-ai', chain: 'search', side: 'below', size: { w: 12, h: 1 } },
    { id: 'favorites-social', chain: 'favorites-ai', side: 'below', size: { w: 12, h: 1 } },
    { id: 'favorites-study', chain: 'favorites-social', side: 'below', size: { w: 12, h: 1 } },
    { id: 'tools', chain: 'favorites-study', side: 'below', size: { w: 12, h: 1 } },
    { id: 'prayer-times', chain: 'tools', side: 'below', size: { w: 6, h: 1 } },
    { id: 'time-gap', chain: 'prayer-times', side: 'end', size: { w: 3, h: 3 } },
  ],
  byWidth: {},
};
