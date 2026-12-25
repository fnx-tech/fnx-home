import { useSourceUrl } from './useSourceUrl';

/** A video from the file area, covering its box: muted, looping, inline; playing only when `play`, else its first frame. */
export function SourceVideo({ file, play }: { file: string; play: boolean }) {
  const src = useSourceUrl({ file });
  if (!src) return null;
  // The key restarts it when `play` flips.
  return <video key={String(play)} src={src} muted loop playsInline autoPlay={play} preload="auto" className="size-full object-cover" />;
}
