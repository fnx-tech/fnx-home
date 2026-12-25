import { useEffect, useState } from 'react';

/** Shared by the cards that tell the time (clock, Time gap). The current time, renewed on every whole minute or second (aligned to the clock, not to when the card opened). */
export function useNow(everySecond = false, frozen = false): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (frozen) return;
    const step = everySecond ? 1000 : 60_000;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        step - (Date.now() % step),
      );
    };
    setNow(new Date());
    schedule();
    return () => clearTimeout(timer);
  }, [everySecond, frozen]);
  return now;
}
