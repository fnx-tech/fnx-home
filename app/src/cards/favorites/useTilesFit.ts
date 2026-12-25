import { useEffect, useLayoutEffect, useState } from 'react';

/** Slack (px) for sub-pixel rounding when a box's content is compared with the box. */
const EDGE = 0.5;

/** True when a tile's content is taller or wider than the tile, or a name is cut (a line past the clamp, a word wider than the tile). */
function tilesCut(node: HTMLElement): boolean {
  const tiles = Array.from(node.querySelectorAll<HTMLElement>('[data-part="site-tile"]'));
  const names = Array.from(node.querySelectorAll<HTMLElement>('[data-part="site-tile-name"]'));
  return (
    tiles.some((tile) => tile.scrollHeight > tile.clientHeight + EDGE || tile.scrollWidth > tile.clientWidth + EDGE) ||
    names.some((name) => {
      // a clamped line adds a whole line; the font's own overhang adds a few px, which cuts nothing
      const line = Number.parseFloat(getComputedStyle(name).lineHeight) || name.clientHeight;
      return name.scrollHeight > name.clientHeight + line / 2 || name.scrollWidth > name.clientWidth + EDGE;
    })
  );
}

/**
 * Checks the drawn tile grid before the browser paints, and again when the web fonts finish loading (the names grow
 * wider while the grid keeps its size). While any tile cuts its icon or name, the level for the box and sites `key`
 * names steps up by one; the strip draws a smaller form for each level until no tile is cut or it draws no tiles (and
 * the check stops). A new key starts again at 0. Where there is no layout nothing is cut.
 */
export function useTilesFit(key: string): { ref: (node: HTMLElement | null) => void; level: number } {
  // the state setter is the callback ref: React keeps it stable
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [stepped, setStepped] = useState<{ key: string; level: number }>({ key: '', level: 0 });
  const [fonts, setFonts] = useState(0);
  const level = stepped.key === key ? stepped.level : 0;

  useEffect(() => {
    const set = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!node || !set) return;
    let live = true;
    const again = () => {
      if (live) setFonts((n) => n + 1);
    };
    set.addEventListener?.('loadingdone', again);
    set.ready.then(again);
    return () => {
      live = false;
      set.removeEventListener?.('loadingdone', again);
    };
  }, [node]);

  useLayoutEffect(() => {
    // `fonts` is read so a font load checks the tiles again
    if (!node || fonts < 0) return;
    if (tilesCut(node)) setStepped({ key, level: level + 1 });
  }, [node, key, level, fonts]);

  return { ref: setNode, level };
}
