import { Text } from '@fenix/ui';
import { WeatherFact } from './WeatherFact';
import { WeatherFooter } from './WeatherFooter';
import { WeatherHighLow } from './WeatherHighLow';
import { WeatherHours } from './WeatherHours';
import { WeatherIcon } from './WeatherIcon';
import { WeatherSun } from './WeatherSun';
import { WeatherTemperature } from './WeatherTemperature';
import type { WeatherPartProps } from './weatherParts';

/**
 * 4×4: the day ahead. The 4×2's now, with sunrise and sunset under the high and low; feels-like, wind, humidity and the
 * UV index (the hours carry the rain); the next six hours with their chance of rain; the next three days. On a short face
 * the days, then the facts step aside; on a narrow one the last two hours do.
 */
export function WeatherLarge(props: WeatherPartProps) {
  const { view } = props;
  const facts = view.uv ? [...view.facts.filter((fact) => fact.id !== 'rain'), view.uv] : view.facts;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-1">
      <div className="flex items-center justify-between gap-3">
        <span className="flex shrink-0 items-center gap-1.5">
          <WeatherTemperature now={view.now} />
          <WeatherIcon name={view.now.icon} className="size-6 shrink-0" />
        </span>
        <span className="flex min-w-0 flex-col items-end">
          <Text size="xs" weight="medium" className="max-w-full truncate">
            {view.now.condition}
          </Text>
          {view.today && <WeatherHighLow today={view.today} />}
          {view.sun && <WeatherSun sun={view.sun} />}
        </span>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-1 [@container(max-height:10rem)]:hidden">
        {facts.map((fact) => (
          <WeatherFact key={fact.id} fact={fact} wind={view.wind} />
        ))}
      </div>

      <WeatherHours hours={view.hours} narrowHidden={(index) => index >= 4} />

      <ul className="grid grid-cols-[repeat(3,auto)] justify-between gap-x-1 [@container(max-height:12rem)]:hidden">
        {view.days.map((day) => (
          <li key={day.label} className="flex min-w-0 flex-col items-center">
            <span className="inline-flex max-w-full items-baseline gap-0.5">
              <Text size="xs" weight="medium" className="truncate">
                {day.label}
              </Text>
              {day.rain && (
                <Text size="xs" tone="info" numeric dir="ltr" className="shrink-0">
                  {day.rain}
                </Text>
              )}
            </span>
            <span className="inline-flex items-center gap-1">
              <span role="img" aria-label={day.condition} className="inline-flex shrink-0">
                <WeatherIcon name={day.icon} className="size-4" />
              </span>
              <span className="inline-flex gap-1" dir="ltr">
                <Text size="xs" weight="semibold" numeric>
                  {day.high}
                </Text>
                <Text size="xs" weight="normal" numeric>
                  {day.low}
                </Text>
              </span>
            </span>
          </li>
        ))}
      </ul>

      <WeatherFooter {...props} />
    </div>
  );
}
