import type { ListedVideo } from './motionbgs';

/** A listed video covering its box, straight from motionbgs.com: muted, looping, inline; playing only when `play`, else its poster. */
export function ListedVideoPlayer({ item, play }: { item: ListedVideo; play: boolean }) {
  // The key restarts it when `play` flips.
  return (
    <video
      key={String(play)}
      src={item.video}
      poster={item.poster}
      muted
      loop
      playsInline
      autoPlay={play}
      preload={play ? 'auto' : 'none'}
      className="size-full object-cover"
    />
  );
}
