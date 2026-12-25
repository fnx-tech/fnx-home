import { SkyPreview } from '../../../sky/SkyPreview';
import type { BackgroundPreviewProps } from '../../backgroundEngine';
import { type DayNightValue, sceneOf } from './dayNightValue';

export function DayNightPreview({ value }: BackgroundPreviewProps<DayNightValue>) {
  return <SkyPreview sky={sceneOf(value)} date={new Date()} />;
}
