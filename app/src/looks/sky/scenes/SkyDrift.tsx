interface SkyDriftProps {
  /** Distance in drawing units, "dx dy". */
  by: string;
  /** Seconds for one pass. */
  seconds: number;
  /** Swing back and forth instead of starting over. */
  isSwing?: boolean;
}

/**
 * Moves its parent group by `by` and back or over again, forever. SVG animation of transform only (UI-B2a); the scene
 * leaves it out entirely when motion is still, and the svg pauses it while the tab is hidden.
 */
export function SkyDrift({ by, seconds, isSwing = false }: SkyDriftProps) {
  return (
    <animateTransform
      attributeName="transform"
      type="translate"
      additive="sum"
      values={isSwing ? `0 0;${by};0 0` : `0 0;${by}`}
      dur={`${seconds}s`}
      repeatCount="indefinite"
    />
  );
}
