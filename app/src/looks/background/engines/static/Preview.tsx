import { SkyPreview } from '../../../sky/SkyPreview';
import { DEFAULT_SKY } from '../../../sky/skyIds';
import type { BackgroundPreviewProps } from '../../backgroundEngine';
import { SourceImage } from '../../SourceImage';
import { type StaticValue, shownPicture, sourceFor } from './staticValue';

/** With no picture chosen the page shows the default sky, so the preview does too. */
export function StaticPreview({ value, isDark }: BackgroundPreviewProps<StaticValue>) {
  const picture = shownPicture(value);
  if (picture === undefined) return <SkyPreview sky={DEFAULT_SKY} date={new Date()} />;
  return <SourceImage source={sourceFor(picture, isDark)} />;
}
