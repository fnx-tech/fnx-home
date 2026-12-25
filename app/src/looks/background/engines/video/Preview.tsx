import { useStillMotion } from '@fenix/ui';
import { SkyPreview } from '../../../sky/SkyPreview';
import { DEFAULT_SKY } from '../../../sky/skyIds';
import type { BackgroundPreviewProps } from '../../backgroundEngine';
import { listedVideo } from './motionbgs';
import { Shown } from './Shown';
import { ownVideo, type VideoValue } from './videoValue';

/** With no video chosen the page shows the default sky, so the preview does too. */
export function VideoPreview({ value }: BackgroundPreviewProps<VideoValue>) {
  const isStill = useStillMotion();
  if (listedVideo(value.current) === undefined && ownVideo(value) === undefined) return <SkyPreview sky={DEFAULT_SKY} date={new Date()} />;
  return <Shown value={value} play={!isStill} />;
}
