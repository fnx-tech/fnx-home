import { SkyScene } from './SkyScene';
import type { SkyId } from './skyIds';
import { skyStateAt } from './skyState';
import { deviceTimeZone } from './solar';

interface SkyPreviewProps {
  sky: SkyId;
  /** The moment to draw. */
  date: Date;
  /** Defaults to the device's zone. */
  timeZone?: string;
  className?: string;
}

/**
 * The same sky drawn small and still for a given time, filling its positioned box (the Weather card's picture).
 * It holds no state and runs no clock: the caller passes the time.
 */
export function SkyPreview({ sky, date, timeZone = deviceTimeZone(), className }: SkyPreviewProps) {
  return <SkyScene sky={sky} state={skyStateAt(date, timeZone, sky)} isAnimated={false} className={className} />;
}
