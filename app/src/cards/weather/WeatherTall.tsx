import { Text } from '@fenix/ui';
import { Moon } from 'lucide-react';
import { WeatherFact } from './WeatherFact';
import { WeatherFooter } from './WeatherFooter';
import { WeatherHighLow } from './WeatherHighLow';
import { WeatherHours } from './WeatherHours';
import { WeatherIcon } from './WeatherIcon';
import { WeatherSun } from './WeatherSun';
import { WeatherTemperature } from './WeatherTemperature';
import type { WeatherPartProps } from './weatherParts';

/**
 * Where each day of the week steps aside: the face's height below which the row is hidden. The parts above and below
 * the week take about 12.6rem with the 2 px gaps, each day row 1rem (the line height of its text); the first three always show.
 * With 52 px squares the face is about 19.25rem high, so six days show.
 */
const WEEK_ROW_HIDDEN = [
  '',
  '',
  '',
  '[@container(max-height:16.6rem)]:hidden',
  '[@container(max-height:17.6rem)]:hidden',
  '[@container(max-height:18.6rem)]:hidden',
  '[@container(max-height:19.6rem)]:hidden',
];
/** The face's width below which the day's chance of rain steps aside, so the day's name keeps room for its three letters (the high and low, the icon and the rain column take about 8 rem beside it). */
const RAIN_HIDDEN = '[@container(max-width:10.6rem)]:hidden';
/** The facts grid and the UV peak and moon line step aside first, on a phone's short face. */
const SHORT_HIDDEN = '[@container(max-height:16.2rem)]:hidden';

/**
 * 4×6: the day and the week. Everything the 4×4 shows, plus today's chance of rain and the air (gusts, dew point,
 * pressure, visibility) in one grid of nine values, six hours at three-hour steps over the next 15, the next seven days as rows,
 * the hour of today's UV peak and the moon's phase.
 */
export function WeatherTall(props: WeatherPartProps) {
  const { view } = props;
  const facts = [...view.facts, ...(view.uv ? [view.uv] : []), ...view.air];
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-0.5">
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

      <div className={`grid grid-cols-[repeat(3,auto)] justify-between gap-x-2 ${SHORT_HIDDEN}`}>
        {facts.map((fact) => (
          <WeatherFact key={fact.id} fact={fact} wind={view.wind} />
        ))}
      </div>

      <WeatherHours hours={view.dayAhead} isShort narrowHidden={(index) => index % 2 === 1} />

      <ul className="flex flex-col">
        {view.week.map((day, index) => (
          <li key={day.label} className={`flex h-4 items-center gap-2 ${WEEK_ROW_HIDDEN[index] ?? ''}`}>
            <Text size="xs" weight="medium" className="min-w-0 flex-1 truncate">
              {day.label}
            </Text>
            <Text size="xs" tone="info" numeric dir="ltr" className={`w-8 shrink-0 text-end ${RAIN_HIDDEN} ${day.rain ? '' : 'invisible'}`}>
              {day.rain ?? '0%'}
            </Text>
            <span role="img" aria-label={day.condition} className="inline-flex shrink-0">
              <WeatherIcon name={day.icon} className="size-3.5" />
            </span>
            <span className="inline-flex w-14 shrink-0 justify-end gap-2" dir="ltr">
              <Text size="xs" weight="semibold" numeric>
                {day.high}
              </Text>
              <Text size="xs" weight="normal" numeric>
                {day.low}
              </Text>
            </span>
          </li>
        ))}
      </ul>

      <div className={`flex min-w-0 items-center justify-between gap-1.5 ${SHORT_HIDDEN}`}>
        {view.uvPeak && (
          <span className="inline-flex shrink-0 items-center gap-1">
            <Text size="xs" weight="normal">
              {view.uvPeak.label}
            </Text>
            <Text size="xs" weight="semibold" numeric dir="ltr">
              {view.uvPeak.time}
            </Text>
          </span>
        )}
        <span className="inline-flex min-w-0 items-center gap-1">
          <Moon className="size-3 shrink-0" aria-hidden />
          <Text size="xs" weight="semibold" className="truncate" aria-label={`${view.moon.label} ${view.moon.phase}`}>
            {view.moon.phase}
          </Text>
        </span>
      </div>

      <WeatherFooter {...props} />
    </div>
  );
}
