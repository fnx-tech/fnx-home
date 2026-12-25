import { LayoutGrid } from 'lucide-react';
import { useFolderImages } from '../../../../platform/store/useFolderImages';
import type { BackgroundPreviewProps } from '../../backgroundEngine';
import { assignTiles } from './mosaicLayout';
import { MOSAIC_DEFAULTS, type MosaicValue, ratioParts } from './mosaicValue';
import { SAMPLE_URLS } from './samples';
import { Tile } from './Tile';

const PREVIEW_TILES = 12;

/** A small fixed grid of the tiles, in the chosen shape. */
export function MosaicPreview({ value: saved, isDark }: BackgroundPreviewProps<MosaicValue>) {
  const value = { ...MOSAIC_DEFAULTS, ...saved };
  const { urls: folderUrls } = useFolderImages(value.folder?.id);
  const urls = value.folder?.id === undefined ? SAMPLE_URLS : folderUrls;
  const cells = urls.length === 0 ? [] : assignTiles(PREVIEW_TILES, urls.length);
  const { w, h } = ratioParts(value.ratio);
  if (cells.length === 0) {
    return (
      <div aria-hidden className="flex size-full items-center justify-center bg-surface-inset text-text-muted">
        <LayoutGrid className="size-1/3" />
      </div>
    );
  }
  return (
    <div
      aria-hidden
      className="grid size-full grid-cols-4 content-center overflow-hidden"
      style={{ filter: value.grayscale ? 'grayscale(1)' : undefined }}
    >
      {cells.map((cell, at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the place is the tile's identity.
        <div key={at} style={{ aspectRatio: `${w} / ${h}` }}>
          <Tile cell={cell} urls={urls} reducedMotion isDark={isDark} />
        </div>
      ))}
    </div>
  );
}
