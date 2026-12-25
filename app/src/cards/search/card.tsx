import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { searchMenu } from './menu';
import { DEFAULT_OPTIONS, OPTIONS_VERSION, upgradeOptions } from './options';
import { PROVIDERS } from './providers';

export const card = defineCard({
  id: 'search',
  nameKey: 'card.search.name',
  // free width, one row tall: at least 4 squares (the field, the engine's icon and the clear button still fit on a
  // phone's 40 px squares), up to the whole grid; the visitor drags it to any width in between
  sizes: [],
  freeResize: { minW: 4, maxW: 20, minH: 1, maxH: 1 },
  startSize: { w: 12, h: 1 },
  // Each engine's address is opened only when the visitor searches: the page navigates there, the card calls none.
  outside: PROVIDERS.flatMap((p) =>
    [p.address, p.addressAr].flatMap((address) =>
      address
        ? [
            {
              address: new URL(address).origin,
              reason: `The visitor's search words are sent to ${p.id} when they search with it; the page leaves for that site.`,
              when: 'only when the visitor searches with this engine, never when the card opens',
            },
          ]
        : [],
    ),
  ),
  options: {
    version: OPTIONS_VERSION,
    upgrade: upgradeOptions,
    defaults: DEFAULT_OPTIONS,
    Part: lazyPart(() => import('./OptionsPart').then((m) => m.SearchOptionsPart)),
  },
  // The search bar draws its own surface, so Default is no frame.
  face: 'none',
  withoutSurfaces: ['transparent', 'color'],
  menu: searchMenu,
  render: lazyRender(() => import('./SearchCard').then((m) => m.SearchCard)),
});
