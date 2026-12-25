import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { favoritesMenu } from './menu';
import { BUILT_IN, DEFAULTS, OPEN_KEYS, OPTIONS_VERSION, ownName, upgradeOptions } from './options';

export const card = defineCard({
  id: 'favorites',
  nameKey: 'card.favorites.name',
  nameOf: ownName,
  sizes: [],
  startSize: { w: 12, h: 1 },
  // The strip draws its own tray (Strip.tsx), so Default is no frame; Solid is the platform's Card.
  face: 'none',
  facePadding: 'none',
  textOnPage: true,
  freeResize: { minW: 2, maxW: 20, minH: 1, maxH: 6 },
  outside: [
    {
      address:
        'The sites a visitor adds to a strip, or has in a bookmark folder the strip shows (their /favicon.ico, or the icon address the visitor types)',
      reason:
        "Shows the added site's own icon next to its link; the browser loads it straight from the site (exception C11). Built-in sites use icons shipped from this site.",
      when: 'when a strip holding an added site is shown, and again when its refresh button is pressed',
    },
    {
      address: "Our own page-info endpoint (fnx.tools/api/page-info), which reads an added site's title and icon link",
      reason:
        'Gives an added site its real name and icon link instead of its domain. It receives only the address the visitor typed and keeps no log.',
      when: 'when a site is added, and when its refresh button is pressed',
    },
  ],
  options: {
    version: OPTIONS_VERSION,
    upgrade: upgradeOptions,
    defaults: DEFAULTS,
    Part: lazyPart(() => import('./OptionsPart').then((m) => m.OptionsPart)),
  },
  copies: { builtIn: BUILT_IN, openKeys: OPEN_KEYS },
  menu: favoritesMenu,
  render: lazyRender(() => import('./Strip').then((m) => m.Strip)),
});
