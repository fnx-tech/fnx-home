import { lazy } from 'react';
import { defineBackgroundEngine } from '../../backgroundEngine';
import { SlideshowRender } from './Render';
import { readSlideshow, SLIDESHOW_DEFAULTS, type SlideshowValue } from './slideshowValue';

/** The pictures of a folder, one after another with a crossfade. */
export const engine = defineBackgroundEngine<SlideshowValue>({
  id: 'slideshow',
  order: 40,
  nameKey: 'name',
  descriptionKey: 'description',
  version: 1,
  defaults: SLIDESHOW_DEFAULTS,
  read: readSlideshow,
  Settings: lazy(() => import('./Settings').then((m) => ({ default: m.SlideshowSettings }))),
  Render: SlideshowRender,
  Preview: lazy(() => import('./Preview').then((m) => ({ default: m.SlideshowPreview }))),
  usesColourMode: false,
  isEmpty: (value) => value.folder?.id === undefined,
});
