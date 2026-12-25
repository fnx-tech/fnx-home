import { Moon, Sun } from 'lucide-react';

interface DayNightProps {
  day: boolean;
  t: (key: string) => string;
  /** The icon's size class. */
  size: string;
}

/** A sun by day, a moon by night, named for screen readers. */
export function DayNight({ day, t, size }: DayNightProps) {
  const Icon = day ? Sun : Moon;
  return (
    <span role="img" aria-label={t(day ? 'card.time-gap.day' : 'card.time-gap.night')} className="inline-flex">
      <Icon aria-hidden className={size} />
    </span>
  );
}
