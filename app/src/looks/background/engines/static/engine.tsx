import { lazy } from 'react';
import { BackgroundLayer } from '../../BackgroundLayer';
import { defineBackgroundEngine } from '../../backgroundEngine';
import { SourceImage } from '../../SourceImage';
import { readStatic, type StaticValue, shownPicture, sourceFor } from './staticValue';

export type { StaticValue } from './staticValue';

export const engine = defineBackgroundEngine<StaticValue>({
  id: 'static',
  order: 10,
  nameKey: 'name',
  descriptionKey: 'description',
  version: 1,
  defaults: { pictures: [] },
  read: readStatic,
  isEmpty: (value) => shownPicture(value) === undefined,
  Settings: lazy(() => import('./Settings').then((m) => ({ default: m.StaticSettings }))),
  Render: ({ value, isDark }) => {
    const source = sourceFor(shownPicture(value), isDark);
    return source ? (
      <BackgroundLayer>
        <SourceImage source={source} />
      </BackgroundLayer>
    ) : null;
  },
  Preview: lazy(() => import('./Preview').then((m) => ({ default: m.StaticPreview }))),
  usesColourMode: true,
});
