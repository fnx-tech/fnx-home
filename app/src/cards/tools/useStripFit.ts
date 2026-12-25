import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type GridFit, gridFit, type StripMeasure, stripFit } from './fit';

function pixels(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/** Slack (px) for sub-pixel rounding when an item's edge is compared with the container's. */
const EDGE = 0.5;

/** A label: an element holding text and no other element (an icon's wrapper may hold a picture wider than its box by design). */
function isText(item: HTMLElement): boolean {
  return item.children.length === 0 && (item.textContent ?? '').trim() !== '';
}

/** True when a drawn item reaches past the container's edge (a line wrapped beyond the lines that fit, or a button wider than the line), or an item's text is cut. */
function overflows(node: HTMLElement): boolean {
  const box = node.getBoundingClientRect();
  const reaches = Array.from(node.children).some((child) => {
    const item = child.getBoundingClientRect();
    return item.top < box.top - EDGE || item.bottom > box.bottom + EDGE || item.left < box.left - EDGE || item.right > box.right + EDGE;
  });
  return (
    reaches ||
    Array.from(node.querySelectorAll<HTMLElement>('*')).some((item) => isText(item) && item.scrollWidth > item.clientWidth + EDGE)
  );
}

/**
 * Calls `again` when the node or any item in it changes size after its first report, and when the web fonts finish
 * loading: the labels grow wider while the container keeps its size, so its ResizeObserver alone would miss it.
 */
function useRemeasure(node: HTMLElement | null, again: () => void) {
  const sizes = useRef(new WeakMap<Element, string>());
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    let live = true;
    const fire = () => {
      if (live) again();
    };
    const seen = sizes.current;
    const observer = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const box = entry.contentRect;
        if (box.width === 0 && box.height === 0) continue;
        const size = `${box.width}x${box.height}`;
        const previous = seen.get(entry.target);
        seen.set(entry.target, size);
        if (previous !== undefined && previous !== size) changed = true;
        if (previous === undefined && entry.target === node && node.dataset.fit !== 'done') changed = true;
      }
      if (changed) fire();
    });
    const watch = () => {
      observer.observe(node);
      for (const child of Array.from(node.children)) observer.observe(child);
    };
    watch();
    const children = new MutationObserver(watch);
    children.observe(node, { childList: true });
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', fire);
    fonts?.ready.then(fire);
    return () => {
      live = false;
      observer.disconnect();
      children.disconnect();
      fonts?.removeEventListener?.('loadingdone', fire);
    };
  }, [node, again]);
}

interface StripState {
  /** The buttons to draw; null when there is no layout to measure (jsdom, a hidden card), so the caller estimates. */
  shown: number | null;
  /** False while every button is drawn so each can be measured. */
  settled: boolean;
  key: string;
  /** True when the drawn result is still broken with no button left to take away: the caller must draw a smaller layout. */
  broken?: boolean;
}

/**
 * The strip's fit, measured as favorites' `useStripFit` does: while measuring the caller draws the label, every button
 * and "All tools", the widths are read in a layout effect before the browser paints, and `stripFit` keeps the ones that
 * fit. Then the drawn result is checked: while an item still wraps below the lines that fit, one more button goes.
 */
export function useStripFit({ count, skip, signature }: { count: number; skip: number; signature: string }) {
  // the state setter is the callback ref: React keeps it stable
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<StripState | null>(null);
  const [changes, setChanges] = useState(0);
  const [again] = useState(() => () => setChanges((n) => n + 1));
  useRemeasure(node, again);
  const key = `${count}|${skip}|${changes}|${signature}`;

  useLayoutEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    if (!state || state.key !== key) {
      node.dataset.fit = 'measuring';
      setState({ shown: count, settled: false, key });
      return;
    }
    if (state.settled) {
      if (!overflows(node)) node.dataset.fit = 'done';
      else if (state.shown !== null && state.shown > 0) setState({ ...state, shown: state.shown - 1 });
      else {
        node.dataset.fit = 'done';
        if (state.shown === 0 && !state.broken) setState({ ...state, broken: true });
      }
      return;
    }
    const box = node.getBoundingClientRect();
    if (box.height === 0) {
      node.dataset.fit = 'none';
      setState({ shown: null, settled: true, key });
      return;
    }
    const style = getComputedStyle(node);
    const children = Array.from(node.children);
    const items = children.slice(skip, skip + count);
    const widthOf = (child: Element | undefined) => child?.getBoundingClientRect().width ?? 0;
    const measure: StripMeasure = {
      width: box.width - pixels(style.paddingLeft) - pixels(style.paddingRight),
      height: box.height - pixels(style.paddingTop) - pixels(style.paddingBottom),
      rowHeight: Math.max(0, ...children.map((child) => child.getBoundingClientRect().height)),
      gap: pixels(style.columnGap),
      heading: skip > 0 ? widthOf(children[0]) : 0,
      items: items.map(widthOf),
      all: widthOf(children[skip + count]),
    };
    setState({ shown: stripFit(measure), settled: true, key });
  }, [node, state, key, count, skip]);

  return {
    ref: setNode,
    shown: state?.shown ?? null,
    measuring: state !== null && !state.settled,
    broken: state?.settled === true && state.key === key && state.broken === true,
  };
}

/** The grid's layout from its area's measured size; null where there is no layout, so the caller estimates. */
export function useGridFit({ count, tileWidth, tileHeight }: { count: number; tileWidth: number; tileHeight: number }) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [area, setArea] = useState<{ width: number; height: number; gap: number } | null>(null);
  const [changes, setChanges] = useState(0);
  const [again] = useState(() => () => setChanges((n) => n + 1));
  useRemeasure(node, again);

  useLayoutEffect(() => {
    // `changes` is read so a resize or a font load measures the area again
    if (!node || typeof ResizeObserver === 'undefined' || changes < 0) return;
    const box = node.getBoundingClientRect();
    if (box.height === 0) return;
    const style = getComputedStyle(node);
    const next = {
      width: box.width - pixels(style.paddingLeft) - pixels(style.paddingRight),
      height: box.height - pixels(style.paddingTop) - pixels(style.paddingBottom),
      gap: pixels(style.columnGap),
    };
    setArea((now) => (now && now.width === next.width && now.height === next.height && now.gap === next.gap ? now : next));
  }, [node, changes]);

  const fit: GridFit | null = area ? gridFit({ ...area, tileWidth, tileHeight }, count) : null;
  return { ref: setNode, fit, area };
}
