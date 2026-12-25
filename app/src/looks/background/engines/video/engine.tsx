import { lazy } from 'react';
import { BackgroundLayer } from '../../BackgroundLayer';
import { defineBackgroundEngine } from '../../backgroundEngine';
import { listedVideo, VIDEO_OUTSIDE } from './motionbgs';
import { Shown } from './Shown';
import { ownVideo, readVideo, type VideoValue } from './videoValue';

export type { VideoValue } from './videoValue';

export const engine = defineBackgroundEngine<VideoValue>({
  id: 'video',
  order: 30,
  nameKey: 'name',
  descriptionKey: 'description',
  version: 1,
  defaults: { videos: [] },
  outside: VIDEO_OUTSIDE,
  read: readVideo,
  isEmpty: (value) => listedVideo(value.current) === undefined && ownVideo(value) === undefined,
  Settings: lazy(() => import('./Settings').then((m) => ({ default: m.VideoSettings }))),
  // With reduced motion the video never starts: the browser shows its first frame (a listed video's poster).
  Render: ({ value, reducedMotion }) =>
    listedVideo(value.current) || ownVideo(value) ? (
      <BackgroundLayer>
        <Shown value={value} play={!reducedMotion} />
      </BackgroundLayer>
    ) : null,
  Preview: lazy(() => import('./Preview').then((m) => ({ default: m.VideoPreview }))),
  usesColourMode: false,
});
