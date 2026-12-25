import { Text } from '@fenix/ui';
import { WeatherHighLow } from './WeatherHighLow';
import { WeatherIcon } from './WeatherIcon';
import { WeatherStatus } from './WeatherStatus';
import { WeatherTemperature } from './WeatherTemperature';
import type { WeatherPartProps } from './weatherParts';

/**
 * 3×2: now, at a glance. The large temperature with the condition's icon and word at the other end, then the place with
 * today's high and low, then when it was updated. On a short face (phone cells) the status line steps aside; on a narrow one the high and low do, so the place keeps its name.
 */
export function WeatherSmall({ view, locate }: WeatherPartProps) {
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <WeatherTemperature now={view.now} />
        <span className="flex min-w-0 flex-col items-end">
          <WeatherIcon name={view.now.icon} className="size-6 shrink-0" />
          <Text size="xs" weight="medium" className="max-w-full truncate">
            {view.now.condition}
          </Text>
        </span>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <Text size="xs" weight="semibold" className="truncate">
          {view.placeName}
        </Text>
        {view.today && <WeatherHighLow today={view.today} className="[@container(max-width:7.5rem)]:hidden" />}
      </div>
      <div className="flex min-w-0 [@container(max-height:4.5rem)]:hidden">
        <WeatherStatus status={view.status} note={locate.note} />
      </div>
    </div>
  );
}
