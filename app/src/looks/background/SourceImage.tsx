import type { PictureSource } from './backgroundChoice';
import { useSourceUrl } from './useSourceUrl';

/** A picture from a web address or the file area, covering its box; nothing while it loads. */
export function SourceImage({ source }: { source: PictureSource | undefined }) {
  const src = useSourceUrl(source);
  return src ? <img alt="" src={src} className="size-full object-cover" /> : null;
}
