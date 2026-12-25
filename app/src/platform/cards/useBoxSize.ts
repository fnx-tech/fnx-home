import { useLayoutEffect, useState } from 'react';

/** A box's size in px; 0 by 0 until it is measured and where there is no layout (jsdom). */
export interface BoxSize {
  width: number;
  height: number;
}

const UNKNOWN: BoxSize = { width: 0, height: 0 };

/**
 * The real pixel size of the element `ref` is given to, kept current by a ResizeObserver. A card uses it to pick a layout
 * that fits its box, whatever the cell size of the grid; its own content never changes this size, so choosing a smaller layout cannot feed back into it.
 */
export function useBoxSize(): BoxSize & { ref: (node: HTMLElement | null) => void } {
  // the state setter is the callback ref: React keeps it stable
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<BoxSize>(UNKNOWN);
  useLayoutEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      const box = node.getBoundingClientRect();
      setSize((now) => (now.width === box.width && now.height === box.height ? now : { width: box.width, height: box.height }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { ref: setNode, ...size };
}
