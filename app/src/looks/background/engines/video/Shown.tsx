import { SourceVideo } from '../../SourceVideo';
import { ListedVideoPlayer } from './ListedVideoPlayer';
import { listedVideo } from './motionbgs';
import { ownVideo, type VideoValue } from './videoValue';

/** What plays: a listed video when `current` names one, else the visitor's own. */
export function Shown({ value, play }: { value: VideoValue | undefined; play: boolean }) {
  const listed = listedVideo(value?.current);
  if (listed) return <ListedVideoPlayer key={listed.id} item={listed} play={play} />;
  const video = ownVideo(value);
  return video ? <SourceVideo key={video.id} file={video.file} play={play} /> : null;
}
