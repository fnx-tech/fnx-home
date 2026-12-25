import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { DEFAULTS, OPTIONS_VERSION, type ToolsOptions, upgradeOptions } from './options';

export const card = defineCard({
  id: 'tools',
  nameKey: 'card.tools.name',
  // free-size: one row tall it is a strip of buttons, from two rows a grid of tiles (options.ts, shapeOf)
  sizes: [],
  startSize: { w: 12, h: 1 },
  freeResize: { minW: 4, maxW: 20, minH: 1, maxH: 6 },
  // The card draws its own shelf, so Default is no frame.
  face: 'none',
  outside: [],
  options: {
    version: OPTIONS_VERSION,
    upgrade: upgradeOptions,
    defaults: DEFAULTS,
    Part: lazyPart(() => import('./OptionsPart').then((m) => m.OptionsPart)),
  },
  render: lazyRender<ToolsOptions>(() => import('./ToolsCard').then((m) => m.ToolsCard)),
});
