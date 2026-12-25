import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { timeGapMenu } from './menu';
import { DEFAULT_OPTIONS, OPTIONS_VERSION, upgradeOptions } from './options';

export const card = defineCard({
  id: 'time-gap',
  nameKey: 'card.time-gap.name',
  sizes: [],
  freeResize: { minW: 3, maxW: 20, minH: 1, maxH: 9 },
  startSize: { w: 3, h: 3 },
  // The list draws its own face (TimeGapCard's `Face`), so Default is no platform frame.
  face: 'none',
  outside: [
    {
      address: 'geocoding-api.open-meteo.com/v1/search',
      reason: 'Finds cities by name, with their time zone, so any city in the world can be added.',
      when: "when the visitor types a city name in the card's options",
    },
  ],
  options: {
    version: OPTIONS_VERSION,
    defaults: DEFAULT_OPTIONS,
    upgrade: upgradeOptions,
    Part: lazyPart(() => import('./TimeGapOptionsPart').then((m) => m.TimeGapOptionsPart)),
  },
  menu: timeGapMenu,
  render: lazyRender(() => import('./TimeGapCard').then((m) => m.TimeGapCard)),
});
