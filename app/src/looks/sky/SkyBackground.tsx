import { useStillMotion } from '@fenix/ui';
import { SkyScene } from './SkyScene';
import type { SkyId } from './skyIds';
import { skyStateAt } from './skyState';
import { deviceTimeZone } from './solar';
import { useSkyClock } from './useSkyClock';

interface SkyBackgroundProps {
  /** The visitor's pick, from `useSkyChoice`. */
  sky: SkyId;
  /** Defaults to the device's zone. */
  timeZone?: string;
}

/**
 * The live sky fixed behind the whole page (FT-L1), the way Fenix's own canvas backgrounds sit: below every sibling,
 * never taking a pointer. Still when the system or Fenix asks for less motion (UI-B2a); paused while the tab is hidden.
 */
export function SkyBackground({ sky, timeZone = deviceTimeZone() }: SkyBackgroundProps) {
  const isStill = useStillMotion();
  const { now, isVisible } = useSkyClock();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[-1]">
      <SkyScene sky={sky} state={skyStateAt(now, timeZone, sky)} isAnimated={!isStill} isPaused={!isVisible} />
    </div>
  );
}
