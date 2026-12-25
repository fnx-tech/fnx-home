import { useLayoutEffect, useRef, useState } from 'react';

/**
 * How many of `total` parts, in order, fit whole in the element `ref` is given to, measured in px along `axis`. The element
 * must have a size of its own (flex-1 with min-h-0, a fixed width) and clip its overflow; its children are the parts, and the
 * caller hides those from index `count` on with the `hidden` attribute. Every part is drawn once before it is first
 * measured, and a hidden part keeps its last measured size. `gap` is the least space kept between parts; the element's own padding and gap count too. Where there is no layout (jsdom) every part fits.
 * `part` is a selector for the element inside each child whose size counts, when the child itself is stretched (a grid column).
 */
export function useFitCount(
  total: number,
  axis: 'width' | 'height' = 'height',
  gap = 0,
  part?: string,
): { ref: (node: HTMLElement | null) => void; count: number } {
  // the state setter is the callback ref: React keeps it stable
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [count, setCount] = useState(total);
  const sizes = useRef<number[]>([]);
  useLayoutEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      const style = getComputedStyle(node);
      const px = (value: string) => Number.parseFloat(value) || 0;
      const room =
        axis === 'height'
          ? node.clientHeight - px(style.paddingTop) - px(style.paddingBottom)
          : node.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
      if (room <= 0) return;
      const between = Math.max(gap, px(axis === 'height' ? style.rowGap : style.columnGap));
      Array.from(node.children).forEach((child, index) => {
        const box = (part ? child.querySelector(part) : child)?.getBoundingClientRect();
        if (!box) return;
        const size = axis === 'height' ? box.height : box.width;
        if (size > 0) sizes.current[index] = size;
      });
      let used = 0;
      let fits = 0;
      while (fits < total) {
        const size = sizes.current[fits];
        if (size === undefined) {
          fits = total;
          break;
        }
        const next = used + size + (fits > 0 ? between : 0);
        if (next > room + 0.5) break;
        used = next;
        fits += 1;
      }
      setCount(fits);
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, total, axis, gap, part]);
  return { ref: setNode, count: Math.min(count, total) };
}
