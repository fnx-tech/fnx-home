import { Text } from '@fenix/ui';
import { WeatherFact } from './WeatherFact';
import { WeatherFooter } from './WeatherFooter';
import { WeatherHighLow } from './WeatherHighLow';
import { WeatherIcon } from './WeatherIcon';
import { WeatherTemperature } from './WeatherTemperature';
import type { WeatherPartProps } from './weatherParts';

/**
 * 4×2: now, and how it feels. The temperature and its icon, the condition with today's high and low at the other end;
 * then feels-like, wind, humidity and today's chance of rain on one line; then the place, the status and "Use my
 * location". On a short face the facts step aside.
 */
export function WeatherMiddle(props: WeatherPartProps) {
  const { view } = props;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between">
      <div className="flex items-center justify-between gap-3">
        <span className="flex shrink-0 items-center gap-1.5">
          <WeatherTemperature now={view.now} />
          <WeatherIcon name={view.now.icon} className="size-6 shrink-0" />
        </span>
        <span className="flex min-w-0 flex-col items-end">
          <Text size="sm" weight="medium" className="max-w-full truncate">
            {view.now.condition}
          </Text>
          {view.today && <WeatherHighLow today={view.today} />}
        </span>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1 [@container(max-height:4.5rem)]:hidden">
        {view.facts.map((fact) => (
          <WeatherFact key={fact.id} fact={fact} wind={view.wind} />
        ))}
      </div>
      <WeatherFooter {...props} />
    </div>
  );
}
