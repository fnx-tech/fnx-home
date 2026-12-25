import type { ArcPoint } from './sceneProps';

/** A repeatable stream of numbers in [0, 1) from a seed, so a drawing laid out by chance is the same on every render. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** `count` stars as [x, y, radius], scattered over the band of the sky from `top` to `bottom`. */
export function starField(count: number, seed: number, top: number, bottom: number): readonly (readonly [number, number, number])[] {
  const next = seeded(seed);
  return Array.from({ length: count }, () => {
    const x = Math.round(next() * 1600);
    const y = Math.round(top + next() * (bottom - top));
    return [x, y, Number((0.8 + next() * 1.3).toFixed(2))] as const;
  });
}

interface ArcShape {
  /** Where the body rises and sets, in drawing units. */
  left: number;
  right: number;
  /** The horizon line, and how far above it the top of the arc is. */
  base: number;
  rise: number;
}

/** The body's point on an arc from `left` to `right`, for its `progress` and `height` from the sky state. */
export function arcPoint(progress: number, height: number, { left, right, base, rise }: ArcShape): ArcPoint {
  return [left + progress * (right - left), base - height * rise];
}

/**
 * The lit part of a moon of radius `r` at `phase` (0 new, 0.5 full), centred on 0 0: a half disc on the lit side closed
 * by the terminator, an ellipse whose width follows the phase. Waxing is lit on the right, as seen from the north.
 */
export function moonLitPath(r: number, phase: number): string {
  const k = Math.cos(2 * Math.PI * phase);
  const rx = Math.max(0.01, Math.abs(k) * r).toFixed(2);
  const isWaxing = phase < 0.5;
  const side = isWaxing ? 1 : 0;
  const back = isWaxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  return `M0 ${-r}A${r} ${r} 0 0 ${side} 0 ${r}A${rx} ${r} 0 0 ${back} 0 ${-r}z`;
}
