import { useDeviceCapabilities } from '@fenix/ui';
import { useEffect, useState } from 'react';
import { useFolderImages } from '../../../../platform/store/useFolderImages';
import type { BackgroundRenderProps } from '../../backgroundEngine';
import { assignTiles, type Cell, changeTile, tileGrid } from './mosaicLayout';
import { INTERVAL_MS, MOSAIC_DEFAULTS, type MosaicValue } from './mosaicValue';
import { SAMPLE_URLS } from './samples';
import { Tile } from './Tile';
import { usePageVisible } from './usePageVisible';

/** The page tiled with the folder's pictures, each shown once; one tile at a time takes a picture that is not on screen. */
export function MosaicRender({ value: saved, isDark, reducedMotion }: BackgroundRenderProps<MosaicValue>) {
  const value = { ...MOSAIC_DEFAULTS, ...saved };
  const { urls: folderUrls } = useFolderImages(value.folder?.id);
  // A chosen folder never shows samples, not even while its pictures are not available.
  const urls = value.folder?.id === undefined ? SAMPLE_URLS : folderUrls;
  const visible = usePageVisible();
  const { screenWidth, screenHeight } = useDeviceCapabilities();
  const grid = tileGrid(screenWidth, screenHeight, value.ratio, value.size);
  const [cells, setCells] = useState<Cell[]>([]);

  useEffect(() => {
    setCells(urls.length === 0 ? [] : assignTiles(grid.count, urls.length));
  }, [urls, grid.count]);

  useEffect(() => {
    if (!visible || urls.length === 0) return;
    const timer = setInterval(() => setCells((current) => changeTile(current, urls.length)), INTERVAL_MS[value.interval]);
    return () => clearInterval(timer);
  }, [visible, urls, value.interval]);

  if (urls.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[-1] overflow-hidden">
      <div
        className="grid size-full content-center justify-center"
        style={{
          gridTemplateColumns: `repeat(${grid.cols}, ${grid.tileWidth}px)`,
          gridAutoRows: `${grid.tileHeight}px`,
          filter: value.grayscale ? 'grayscale(1)' : undefined,
        }}
      >
        {cells.map((cell, at) => (
          // A tile keeps its place in the grid; what it shows changes.
          // biome-ignore lint/suspicious/noArrayIndexKey: the place is the tile's identity.
          <Tile key={at} cell={cell} urls={urls} reducedMotion={reducedMotion} isDark={isDark} />
        ))}
      </div>
    </div>
  );
}
