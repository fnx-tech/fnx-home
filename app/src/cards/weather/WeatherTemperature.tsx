import { Text } from '@fenix/ui';
import type { WeatherView } from './weatherView';

/** The large figure of every size: the number in the display face with its unit small and raised; read aloud as one value. */
export function WeatherTemperature({ now }: { now: WeatherView['now'] }) {
  return (
    <span className="inline-flex shrink-0 items-start" dir="ltr">
      <span className="sr-only">{now.temperature}</span>
      <Text size="4xl" weight="bold" font="display" numeric aria-hidden="true">
        {now.value}
      </Text>
      <Text size="sm" weight="semibold" font="display" aria-hidden="true" className="mt-1">
        {now.unit}
      </Text>
    </span>
  );
}
