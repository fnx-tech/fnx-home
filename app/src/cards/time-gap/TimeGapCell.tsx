import { formatTime, Text } from '@fenix/ui';
import { DayNight } from './DayNight';
import { GapBadge } from './GapBadge';
import { type Gap, isDay } from './gap';
import type { WideStep } from './scale';

interface TimeGapCellProps {
  name: string;
  timeZone: string;
  gap: Gap;
  now: Date;
  t: (key: string) => string;
  step: WideStep;
  /** When the cities do not all fit, each takes a slot this many px wide, its words in the middle and a long name ending in an ellipsis. */
  slot?: number;
}

/**
 * One city on a wide card, as wide as its words. Stacked: the day/night icon and the name over the time, the figure,
 * over the gap and the "tomorrow" or "yesterday" note. On one line in a face too short to stack, in the same order; a
 * narrow face drops the note, then the icon, then the gap, as the small list drops its gap in a face one row high.
 */
export function TimeGapCell({ name, timeZone, gap, now, t, step, slot }: TimeGapCellProps) {
  const slotted = slot ? { width: slot } : undefined;
  const note = gap.day !== 0 ? t(gap.day > 0 ? 'card.time-gap.tomorrow' : 'card.time-gap.yesterday') : null;
  const icon = <DayNight day={isDay(now, timeZone)} t={t} size={step.icon} />;
  const time = (
    <Text
      size={step.time}
      fluid={false}
      font={step.line ? undefined : 'display'}
      weight="bold"
      numeric
      dir="ltr"
      className="shrink-0 whitespace-nowrap"
    >
      {formatTime(now, timeZone)}
    </Text>
  );
  const badge = (
    <GapBadge
      minutes={gap.minutes}
      t={t}
      size={step.badge}
      className={`shrink-0 whitespace-nowrap${step.line ? ' [@container(max-width:10.5rem)]:hidden' : ''}`}
    />
  );
  const noteText = note && (
    <Text size={step.note} tone="muted" className="shrink-0 whitespace-nowrap [@container(max-width:15rem)]:hidden" data-part="note">
      {note}
    </Text>
  );

  if (step.line) {
    return (
      <div
        data-slot="time-gap-cell"
        className={`flex min-w-0 shrink-0 snap-start items-center justify-center ${step.gap} ${step.pad}`}
        style={slotted}
      >
        <span className="inline-flex shrink-0 [@container(max-width:12rem)]:hidden">{icon}</span>
        <Text size={step.name} weight="medium" className="min-w-0 truncate">
          {name}
        </Text>
        {time}
        {badge}
        {noteText}
      </div>
    );
  }

  return (
    <div
      data-slot="time-gap-cell"
      className={`flex min-w-0 shrink-0 snap-start flex-col items-center justify-center text-center ${step.gap} ${step.pad}`}
      style={slotted}
    >
      <div className="flex max-w-full min-w-0 items-center gap-1.5">
        <span className="inline-flex shrink-0">{icon}</span>
        <Text size={step.name} weight="medium" className="min-w-0 truncate">
          {name}
        </Text>
      </div>
      {time}
      <div className="flex items-center gap-1.5">
        {badge}
        {noteText}
      </div>
    </div>
  );
}
