import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { autoFit, type FlowMeasure, measuredSites } from './capacity';
import type { IconSize } from './options';

interface FitState {
  /** The sites to draw; null when there is nothing to measure (no layout), so the caller estimates. */
  shown: number | null;
  /** False while the probe passes run: every site is rendered so each can be measured. */
  settled: boolean;
  /** The measurement this state belongs to; a different key starts a new probe. */
  key: string;
  /** Auto size only: the size drawn now (the one being probed while unsettled, the chosen one after). */
  size?: 'lg' | 'sm';
  /** Auto size only: the names are dropped (small icon-only buttons), being probed or chosen. */
  bare?: boolean;
  /** Auto size only: the flow measured with large buttons, kept while small ones are probed. */
  large?: FlowMeasure;
  /** Auto size only: the flow measured with small labelled buttons, kept while the icon-only ones are probed. */
  small?: FlowMeasure;
  /** True when the drawn result is still broken with no site left to take away: the caller must draw a smaller layout. */
  broken?: boolean;
}

interface FitInput {
  /** How many sites the strip has. */
  count: number;
  /** Flow children before the first site (the inline strip name). */
  skip: number;
  /** Everything that changes how wide or tall the items are (sites, names, icon size, labels); a change re-measures. */
  signature: string;
  /** The Auto icon size: the strip draws large buttons, then small ones, and keeps the one that shows more sites. */
  auto?: boolean;
  /** The site names show beside their icons; Auto then also probes small icon-only buttons. */
  names?: boolean;
  /** The first child is the strip's name on a line of its own, above the sites: its height and the gap come off the lines' room, and it is not an item. */
  lead?: boolean;
}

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
 * Measures how many sites fit the strip's flow container, in its real layout. While `measuring` the caller renders
 * the inline name (if any), every site and then the "+N" button, so each real width and the row height can be read;
 * `measuredSites` (capacity.ts) turns them into the count that fits the lines the height holds. It all happens in a
 * layout effect, before the browser paints. Then the drawn result is checked: while an item still sits below the
 * lines that fit, one more site goes behind the button.
 *
 * The widths change after the first measure when the web font or a favicon arrives, and the container's own size does
 * not, so its ResizeObserver alone misses it: the strip also measures again when the fonts finish loading and when a
 * drawn item changes size (a favicon that resizes its item is caught there; a load listener would loop, since each
 * measuring pass mounts the hidden sites again and their cached favicons load again).
 */
export function useStripFit({ count, skip, signature, auto = false, names = false, lead = false }: FitInput): {
  ref: (node: HTMLElement | null) => void;
  shown: number | null;
  measuring: boolean;
  /** The size to draw when `auto`: large until the strip is measured and wherever there is no layout. */
  size: Extract<IconSize, 'lg' | 'sm'>;
  /** The names are dropped by Auto (small icon-only buttons are the better fit). */
  bare: boolean;
  /** Measured and drawn with every site taken away, the flow still does not fit its box. */
  broken: boolean;
} {
  // the state setter is the callback ref: React keeps it stable, so no manual memo is needed (UI-K5)
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<FitState | null>(null);
  const [changes, setChanges] = useState(0);
  const sizes = useRef(new WeakMap<Element, string>());
  const key = `${count}|${skip}|${changes}|${signature}`;

  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    let live = true;
    const again = () => {
      if (live) setChanges((n) => n + 1);
    };
    const seen = sizes.current;
    // the container and every item in it; the first report of each is the size already measured, only a new size counts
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
      if (changed) again();
    });
    const watch = () => {
      observer.observe(node);
      for (const child of Array.from(node.children)) observer.observe(child);
    };
    watch();
    // items come and go as the count changes: watch the new ones too
    const children = new MutationObserver(watch);
    children.observe(node, { childList: true });
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener?.('loadingdone', again);
    fonts?.ready.then(again);
    return () => {
      live = false;
      observer.disconnect();
      children.disconnect();
      fonts?.removeEventListener?.('loadingdone', again);
    };
  }, [node]);

  useLayoutEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    if (!state || state.key !== key) {
      node.dataset.fit = 'measuring';
      setState({ shown: count, settled: false, key, size: 'lg' });
      return;
    }
    if (state.settled) {
      // the check of the drawn result: nothing may wrap past the lines that fit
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
      // no layout (jsdom, a hidden card): the caller estimates
      node.dataset.fit = 'none';
      setState({ shown: null, settled: true, key, size: 'lg' });
      return;
    }
    const style = getComputedStyle(node);
    const width = box.width - pixels(style.paddingLeft) - pixels(style.paddingRight);
    const gap = pixels(style.columnGap);
    const title = lead ? (node.firstElementChild?.getBoundingClientRect().height ?? 0) + gap : 0;
    const height = box.height - pixels(style.paddingTop) - pixels(style.paddingBottom) - title;
    const widthOf = (child: Element | undefined) => child?.getBoundingClientRect().width ?? 0;
    const children = Array.from(node.children);
    const sites = children.slice(skip, skip + count);
    const flow: FlowMeasure = {
      width,
      height,
      rowHeight: Math.max(0, ...sites.map((child) => child.getBoundingClientRect().height)),
      gap,
      heading: skip > 0 && !lead ? widthOf(children[0]) : 0,
      sites: sites.map(widthOf),
      button: widthOf(children[skip + count]),
    };
    if (auto) {
      // up to three passes: large buttons, small ones, then (names on) small icon-only ones; the strip redraws them in between
      if (state.size !== 'sm') {
        setState({ ...state, size: 'sm', large: flow });
        return;
      }
      if (state.large && !state.small) {
        if (names) {
          setState({ ...state, bare: true, small: flow });
          return;
        }
        const fit = autoFit(state.large, flow);
        setState({ shown: fit.shown, settled: true, key, size: fit.size });
        return;
      }
      if (state.large && state.small) {
        const fit = autoFit(state.large, state.small, flow);
        setState({ shown: fit.shown, settled: true, key, size: fit.size, bare: fit.bare === true });
        return;
      }
    }
    setState({ shown: measuredSites(flow), settled: true, key, size: 'lg' });
  }, [node, state, key, count, skip, auto, names, lead]);

  return {
    ref: setNode,
    shown: state?.shown ?? null,
    measuring: state !== null && !state.settled,
    size: state?.size ?? 'lg',
    bare: state?.bare ?? false,
    broken: state?.settled === true && state.key === key && state.broken === true,
  };
}
