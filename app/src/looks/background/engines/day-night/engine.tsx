import { lazy } from 'react';
import { SkyBackground } from '../../../sky/SkyBackground';
import { DEFAULT_SKY, isSkyId } from '../../../sky/skyIds';
import { type SkyPhase, skyStateAt } from '../../../sky/skyState';
import { deviceTimeZone } from '../../../sky/solar';
import { useSkyClock } from '../../../sky/useSkyClock';
import { defineBackgroundEngine } from '../../backgroundEngine';
import { useDeclareTone } from '../../useSampledTone';
import { type DayNightValue, sceneOf } from './dayNightValue';

export type { DayNightValue } from './dayNightValue';

/** The scenes are light by day and dark from dusk to dawn, the same line the automatic theme draws (`useSkyTheme`). */
export const toneOfPhase = (phase: SkyPhase) => (phase === 'day' ? 'light' : 'dark');

/** The live scene; it declares its tone from the phase, so nothing is measured. */
function Render({ value }: { value: DayNightValue }) {
  const sky = sceneOf(value);
  const { now } = useSkyClock();
  useDeclareTone(toneOfPhase(skyStateAt(now, deviceTimeZone(), sky).phase));
  // The sky keeps itself still when the system or Fenix asks for less motion.
  return <SkyBackground sky={sky} />;
}

export const engine = defineBackgroundEngine<DayNightValue>({
  id: 'day-night',
  order: 20,
  nameKey: 'name',
  descriptionKey: 'description',
  version: 1,
  defaults: { scene: DEFAULT_SKY },
  read: (value) =>
    typeof value === 'object' && value !== null && isSkyId((value as DayNightValue).scene) ? (value as DayNightValue) : undefined,
  Settings: lazy(() => import('./Settings').then((m) => ({ default: m.DayNightSettings }))),
  Render,
  Preview: lazy(() => import('./Preview').then((m) => ({ default: m.DayNightPreview }))),
  usesColourMode: false,
});
