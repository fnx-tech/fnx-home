import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { clockMenu } from './menu';
import { DEFAULT_OPTIONS, OPTIONS_VERSION, upgradeOptions } from './options';

export const card = defineCard({
  id: 'clock',
  nameKey: 'card.clock.name',
  // Three shapes at any size: 1:1 (the face), 1:2 (the face over the information) and 2:1 (the face beside it). Fenix
  // locks the ratio while resizing.
  sizes: [],
  freeResize: {
    minW: 2,
    maxW: 6,
    minH: 2,
    maxH: 12,
    ratios: [
      { w: 1, h: 1 },
      { w: 1, h: 2 },
      { w: 2, h: 1 },
    ],
  },
  startSize: { w: 2, h: 4 },
  // The clock draws its own background, so Default is no frame.
  face: 'none',
  outside: [],
  options: {
    version: OPTIONS_VERSION,
    upgrade: upgradeOptions,
    defaults: DEFAULT_OPTIONS,
    Part: lazyPart(() => import('./OptionsPart').then((m) => m.ClockOptionsPart)),
  },
  menu: clockMenu,
  render: lazyRender(() => import('./ClockCard').then((m) => m.ClockCard)),
});
