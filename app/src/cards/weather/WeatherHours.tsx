import { Text } from '@fenix/ui';
import { WeatherIcon } from './WeatherIcon';
import type { WeatherHour } from './weatherView';

/**
 * A strip of hours: the time, the icon, the temperature and, when it is 10% or more, the chance of rain in the info tone
 * (the row keeps its place when it is empty, so the strip does not jump). `isShort` writes the hour alone ("15"), for
 * eight columns in a narrow card; the full time is still read aloud. `narrowHidden` names the columns that step aside
 * on a narrow face.
 */
export function WeatherHours({
  hours,
  isShort = false,
  narrowHidden,
}: {
  hours: WeatherHour[];
  isShort?: boolean;
  narrowHidden: (index: number) => boolean;
}) {
  return (
    <ul className="flex justify-between gap-0.5">
      {hours.map((hour, index) => (
        <li
          key={hour.label}
          className={`flex min-w-0 flex-col items-center ${narrowHidden(index) ? '[@container(max-width:11rem)]:hidden' : ''}`}
        >
          {isShort ? (
            <>
              <Text size="xs" weight="normal" numeric dir="ltr" aria-hidden="true">
                {hour.short}
              </Text>
              <span className="sr-only">{hour.label}</span>
            </>
          ) : (
            <Text size="xs" weight="normal" numeric dir="ltr">
              {hour.label}
            </Text>
          )}
          <span role="img" aria-label={hour.condition} className="inline-flex h-4 items-center">
            <WeatherIcon name={hour.icon} className="size-4" />
          </span>
          <Text size="xs" weight="semibold" numeric dir="ltr">
            {hour.temperature}
          </Text>
          <Text size="xs" tone="info" numeric dir="ltr" className={hour.rain ? undefined : 'invisible'}>
            {hour.rain ?? '0%'}
          </Text>
        </li>
      ))}
    </ul>
  );
}
