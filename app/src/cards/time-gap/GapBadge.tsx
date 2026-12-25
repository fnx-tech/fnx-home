import { Badge, type BadgeSize } from '@fenix/ui';
import { splitGap } from './gap';

/** "+3 h", "−1 h 30", "+45 min", or "same time", from the card's words. */
export function gapText(minutes: number, t: (key: string) => string): string {
  if (minutes === 0) return t('card.time-gap.same');
  const { sign, hours, minutes: rest } = splitGap(minutes);
  const key = hours === 0 ? 'minutes' : rest === 0 ? 'hours' : 'hours-minutes';
  return t(`card.time-gap.gap-${key}`).replace('{sign}', sign).replace('{h}', String(hours)).replace('{m}', String(rest));
}

/** Ahead and behind each get their own tone, so the sign reads before the number. */
function gapTone(minutes: number): 'info' | 'warning' | 'neutral' {
  return minutes > 0 ? 'info' : minutes < 0 ? 'warning' : 'neutral';
}

interface GapBadgeProps {
  minutes: number;
  t: (key: string) => string;
  size: BadgeSize;
  className?: string;
}

/** The gap to the device's time as a toned badge, read aloud as "3 h ahead of you". */
export function GapBadge({ minutes, t, size, className }: GapBadgeProps) {
  const gapWord = gapText(minutes, t);
  const spoken = minutes === 0 ? gapWord : t(minutes > 0 ? 'card.time-gap.ahead' : 'card.time-gap.behind').replace('{gap}', gapWord);
  return (
    <Badge size={size} tone={gapTone(minutes)} className={className}>
      <span role="img" aria-label={spoken}>
        <bdi dir="ltr">{gapWord}</bdi>
      </span>
    </Badge>
  );
}
