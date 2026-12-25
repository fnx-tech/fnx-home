import { useEffect, useRef, useState } from 'react';
import { type Cell, cellKey, fillColour } from './mosaicLayout';

const FADE_MS = 1000;

function Layer({ cell, urls, fadeIn, isDark }: { cell: Cell; urls: string[]; fadeIn: boolean; isDark: boolean }) {
  // A layer that arrives over another is mounted clear and fades in on the next frame.
  const [shown, setShown] = useState(!fadeIn);
  useEffect(() => {
    if (shown) return;
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [shown]);
  const style = { opacity: shown ? 1 : 0, transition: fadeIn ? `opacity ${FADE_MS}ms ease-in-out` : 'none' };
  if ('picture' in cell) return <img alt="" src={urls[cell.picture]} className="absolute inset-0 size-full object-cover" style={style} />;
  // The colour also fades when the mode changes, so the switch is calm.
  return (
    <div
      className="absolute inset-0"
      style={{
        ...style,
        backgroundColor: fillColour(cell.colour, isDark),
        transition: `${style.transition === 'none' ? '' : `${style.transition}, `}background-color ${FADE_MS}ms ease-in-out`,
      }}
    />
  );
}

interface TileProps {
  cell: Cell;
  urls: string[];
  reducedMotion: boolean;
  isDark: boolean;
}

/** One tile: when its cell changes the new content fades in over the old, which goes once the fade is done. */
export function Tile({ cell, urls, reducedMotion, isDark }: TileProps) {
  const next = useRef(0);
  const [layers, setLayers] = useState<{ id: number; cell: Cell }[]>(() => [{ id: next.current++, cell }]);
  const key = cellKey(cell);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the cell's key says when it is a different cell.
  useEffect(() => {
    setLayers((current) => {
      const top = current[current.length - 1];
      if (top && cellKey(top.cell) === key) return current;
      const arriving = { id: next.current++, cell };
      return reducedMotion ? [arriving] : [...current.slice(-1), arriving];
    });
    if (reducedMotion) return;
    const timer = setTimeout(() => setLayers((current) => current.slice(-1)), FADE_MS + 100);
    return () => clearTimeout(timer);
  }, [key, reducedMotion]);
  return (
    <div className="relative size-full overflow-hidden">
      {layers.map((layer, at) => (
        <Layer key={layer.id} cell={layer.cell} urls={urls} fadeIn={at > 0} isDark={isDark} />
      ))}
    </div>
  );
}
