import { cn, Text } from '@fenix/ui';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { WeatherView } from './weatherView';

/** Today's high and low as two arrows with their degrees; the words are there for screen readers. */
export function WeatherHighLow({ today, className }: { today: NonNullable<WeatherView['today']>; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5', className)}>
      <span className="inline-flex items-center">
        <ArrowUp className="size-3" aria-hidden />
        <Text as="span" size="xs" weight="semibold" numeric dir="ltr" aria-label={`${today.highLabel} ${today.high}`}>
          {today.high}
        </Text>
      </span>
      <span className="inline-flex items-center">
        <ArrowDown className="size-3" aria-hidden />
        <Text as="span" size="xs" weight="normal" numeric dir="ltr" aria-label={`${today.lowLabel} ${today.low}`}>
          {today.low}
        </Text>
      </span>
    </span>
  );
}
