interface SkyTwinkleProps {
  /** Seconds for one dim and back. */
  seconds: number;
  /** Seconds before the first dim, so neighbours do not move together. */
  delay?: number;
  /** The faintest opacity reached. */
  low?: number;
}

/** Dims its parent and brings it back, forever: stars, shimmer on the water, an owl's blink. Opacity only (UI-B2a). */
export function SkyTwinkle({ seconds, delay = 0, low = 0.3 }: SkyTwinkleProps) {
  return <animate attributeName="opacity" values={`1;${low};1`} dur={`${seconds}s`} begin={`${delay}s`} repeatCount="indefinite" />;
}
