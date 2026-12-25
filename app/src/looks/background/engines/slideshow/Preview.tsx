import { Images } from 'lucide-react';
import { useFolderImages } from '../../../../platform/store/useFolderImages';
import type { BackgroundPreviewProps } from '../../backgroundEngine';
import type { SlideshowValue } from './slideshowValue';

/** The first picture of the folder, or an empty frame before one is chosen. */
export function SlideshowPreview({ value }: BackgroundPreviewProps<SlideshowValue>) {
  const { urls } = useFolderImages(value?.folder?.id);
  const first = urls[0];
  return first ? (
    <img alt="" src={first} className="size-full object-cover" />
  ) : (
    <div aria-hidden className="flex size-full items-center justify-center bg-surface-inset text-text-muted">
      <Images className="size-1/3" />
    </div>
  );
}
