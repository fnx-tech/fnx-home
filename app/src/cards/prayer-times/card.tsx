import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { prayerMenu } from './menu';
import { PRAYER_OPTIONS_DEFAULTS, PRAYER_OPTIONS_VERSION, upgradeOptions } from './options';

export const card = defineCard({
  id: 'prayer-times',
  nameKey: 'card.prayer-times.name',
  sizes: [
    { w: 2, h: 1 },
    { w: 6, h: 1 },
    { w: 6, h: 2 },
  ],
  startSize: { w: 6, h: 1 },
  // The card draws its own face (PrayerFace), so Default is no platform frame.
  face: 'none',
  outside: [],
  options: {
    version: PRAYER_OPTIONS_VERSION,
    upgrade: upgradeOptions,
    defaults: PRAYER_OPTIONS_DEFAULTS,
    Part: lazyPart(() => import('./PrayerOptionsPart').then((m) => m.PrayerOptionsPart)),
  },
  menu: prayerMenu,
  render: lazyRender(() => import('./PrayerTimesCard').then((m) => m.PrayerTimesCard)),
});
