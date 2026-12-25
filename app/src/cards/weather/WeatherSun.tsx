import { Text } from '@fenix/ui';
import { Sunrise, Sunset } from 'lucide-react';
import type { WeatherView } from './weatherView';

/** Today's sunrise and sunset, each after its icon; the words are read aloud with the times. */
export function WeatherSun({ sun }: { sun: NonNullable<WeatherView['sun']> }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span className="inline-flex items-center gap-1">
        <Sunrise className="size-3" aria-hidden />
        <Text as="span" size="xs" weight="semibold" numeric dir="ltr" aria-label={`${sun.riseLabel} ${sun.rise}`}>
          {sun.rise}
        </Text>
      </span>
      <span className="inline-flex items-center gap-1">
        <Sunset className="size-3" aria-hidden />
        <Text as="span" size="xs" weight="semibold" numeric dir="ltr" aria-label={`${sun.setLabel} ${sun.set}`}>
          {sun.set}
        </Text>
      </span>
    </span>
  );
}
