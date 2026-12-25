import { useLayoutEffect, useState } from 'react';

/**
 * Whether what `ref` is given to came out too wide for its room (`overflows`), while `watch` says it was reckoned to fit.
 * The widths `scale.ts` reckons with are estimates, and a style's bolder face or framed badge can beat them; the answer
 * holds for one `key` (the face's size and its cities), so a new size is judged afresh.
 */
export function useCrowded(
  key: string,
  watch: boolean,
  overflows: (node: HTMLElement) => boolean,
): { ref: (node: HTMLElement | null) => void; crowded: boolean } {
  // the state setter is the callback ref: React keeps it stable
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [crowdedAt, setCrowdedAt] = useState<string | null>(null);
  const crowded = crowdedAt === key;
  useLayoutEffect(() => {
    if (!node || !watch || crowded || typeof ResizeObserver === 'undefined') return;
    let live = true;
    const read = () => {
      if (live && overflows(node)) setCrowdedAt(key);
    };
    read();
    // A web font that arrives late widens the words without resizing the box.
    document.fonts?.ready.then(read);
    const observer = new ResizeObserver(read);
    for (const watched of [node, ...node.children]) observer.observe(watched);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [node, key, watch, crowded, overflows]);
  return { ref: setNode, crowded };
}
