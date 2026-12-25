import { lazy } from 'react';
import { defineBackgroundEngine } from '../../backgroundEngine';
import { MOSAIC_DEFAULTS, type MosaicValue, readMosaic, upgradeMosaic } from './mosaicValue';
import { MosaicRender } from './Render';

/** The page tiled with the pictures of a folder, one tile changing at a time. */
export const engine = defineBackgroundEngine<MosaicValue>({
  id: 'mosaic',
  order: 50,
  nameKey: 'name',
  descriptionKey: 'description',
  version: 2,
  upgrade: upgradeMosaic,
  defaults: MOSAIC_DEFAULTS,
  read: readMosaic,
  Settings: lazy(() => import('./Settings').then((m) => ({ default: m.MosaicSettings }))),
  Render: MosaicRender,
  Preview: lazy(() => import('./Preview').then((m) => ({ default: m.MosaicPreview }))),
  usesColourMode: false,
  isEmpty: (value) => value.folder?.id === undefined,
});
