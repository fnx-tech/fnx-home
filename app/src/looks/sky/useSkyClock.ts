import { useEffect, useState } from 'react';

/** How often the sun and moon move along their arc: once a minute is finer than the eye can see. */
const TICK_MS = 60_000;

export interface UseSkyClockReturn {
  now: Date;
  /** False while the tab is hidden; the clock then stops and catches up on return. */
  isVisible: boolean;
}

const tabVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/** The current time for the sky, ticking once a minute and paused while the tab is hidden. */
export function useSkyClock(): UseSkyClockReturn {
  const [now, setNow] = useState(() => new Date());
  const [isVisible, setIsVisible] = useState(tabVisible);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      setNow(new Date());
      timer ??= setInterval(() => setNow(new Date()), TICK_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const handleVisibility = () => {
      const visible = tabVisible();
      setIsVisible(visible);
      if (visible) start();
      else stop();
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return { now, isVisible };
}
