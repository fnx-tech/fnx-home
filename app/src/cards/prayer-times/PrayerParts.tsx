import { Badge, cn, Text } from '@fenix/ui';
import { useFitCount } from '../../platform/cards/useFitCount';
import { PrayerScene } from './PrayerScene';
import type { PrayerRowView, PrayerView } from './prayerView';

export interface PrayerPartProps {
  view: PrayerView;
  t: (key: string) => string;
  /** The current prayer's scene moves (6x2); false in a preview and under reduced motion. */
  isAnimated: boolean;
  /** False under the Transparent and Colour surfaces: the scenes draw no sky fill (6x2). */
  isFilled: boolean;
}

/** The short countdown on screen, the full form as its accessible name. */
function Countdown({ view }: { view: PrayerView }) {
  return (
    <span role="img" aria-label={view.countdownLong}>
      {view.countdown}
    </span>
  );
}

/**
 * Steps by the box's real pixels (the face is the container): below 22.5 rem wide six columns cannot hold names and
 * Western times at the normal size, so the names go (still read aloud) and the times shrink; below 3.5 rem high a
 * name over a time does not fit, so the names go.
 */
const NARROW_NAME = '[@container(max-width:22.5rem)]:sr-only';
const SHORT_NAME = '[@container(max-height:3.5rem)]:sr-only';

/** 2x1: the next prayer only, its name over its time over the time left, one line each. Short boxes drop the time left, then the name. */
export function PrayerNext({ view, isFilled }: PrayerPartProps) {
  return (
    <div className="flex h-full min-w-0 flex-col justify-center">
      <Text size="sm" weight="semibold" tone="primary" className="truncate [@container(max-height:2.9rem)]:sr-only">
        {view.next.name}
      </Text>
      <Text size="sm" weight="semibold" numeric dir="ltr" className="self-start">
        {view.next.time}
      </Text>
      <Text size="xs" tone={isFilled ? 'muted' : 'default'} className="truncate whitespace-nowrap [@container(max-height:3.9rem)]:hidden">
        <Countdown view={view} />
      </Text>
    </div>
  );
}

function rowTone(row: PrayerRowView, isFilled: boolean) {
  if (row.isNext) return 'primary';
  if (!row.passed) return 'default';
  return isFilled ? 'muted' : 'default';
}

/** The least space kept between two neighbouring times, px. */
const TIME_GAP = 8;
const TIME = '[data-part="time"]';

/**
 * The columns that fit: all six in the day's order while their times fit side by side with `TIME_GAP` between them, else
 * only as many whole ones as do, from the next prayer on. `columns` is `view.rows` with the next prayer's own row.
 */
function useColumns(view: PrayerView) {
  const all = view.rows.map((row) => (row.id === view.next.id ? view.next : row));
  const fit = useFitCount(all.length, 'width', TIME_GAP, TIME);
  const start =
    fit.count < all.length
      ? Math.max(
          0,
          all.findIndex((row) => row.isNext),
        )
      : 0;
  const columns = [...all.slice(start), ...all.slice(0, start)];
  return { ref: fit.ref, columns, count: fit.count, style: { gridTemplateColumns: `repeat(${fit.count}, minmax(0, 1fr))` } };
}

/** All the times that fit, each as its name over its time, the next one in the primary tone and `aria-current`. */
function PrayerList({ view, t, isFilled, className }: PrayerPartProps & { className: string }) {
  const { ref, columns, count, style } = useColumns(view);
  return (
    <ol ref={ref} aria-label={t('card.prayer-times.all')} className={className} style={style}>
      {columns.map((row, index) => (
        <li
          key={row.id}
          hidden={index >= count}
          aria-current={row.isNext ? 'true' : undefined}
          className="flex min-w-0 flex-col items-center"
        >
          <Text
            size="xs"
            tone={rowTone(row, isFilled)}
            weight={row.isNext ? 'semibold' : 'normal'}
            className={cn('truncate', NARROW_NAME, SHORT_NAME)}
          >
            {row.name}
          </Text>
          <Text size="sm" weight="semibold" tone={rowTone(row, isFilled)} numeric dir="ltr" data-part="time">
            {row.time}
          </Text>
        </li>
      ))}
    </ol>
  );
}

/** 6x1: the six times in one row; a box too narrow for six keeps the next prayers that fit. */
export function PrayerRow(props: PrayerPartProps) {
  return <PrayerList {...props} className="grid h-full list-none items-center gap-1" />;
}

/** Where the countdown sits under its column: centred, or held to the card's edge under the first and last. */
function badgePlace(index: number, count: number) {
  if (index === 0) return 'self-start';
  return index === count - 1 ? 'self-end' : 'self-center';
}

/**
 * 6x2: one column per prayer (as many as fit), each a small drawn sky over its name and time. The current prayer's sky moves gently;
 * the next one is ringed, in the primary tone and `aria-current`, with the time left under it. After Isha the next is
 * tomorrow's Fajr, so the Fajr column shows tomorrow's time.
 */
export function PrayerDetailed({ view, t, isAnimated, isFilled }: PrayerPartProps) {
  const { ref, columns, count, style } = useColumns(view);
  return (
    <ol
      ref={ref}
      aria-label={t('card.prayer-times.all')}
      className="grid h-full list-none gap-1 [@container(min-width:22.5rem)]:gap-2"
      style={style}
    >
      {columns.map((row, index) => {
        const isCurrent = row.id === view.current;
        return (
          <li
            key={row.id}
            hidden={index >= count}
            aria-current={row.isNext ? 'true' : undefined}
            data-prayer-current={isCurrent ? 'true' : undefined}
            className="flex min-h-0 min-w-0 flex-col items-center gap-0.5"
          >
            <PrayerScene
              prayer={row.id}
              isAnimated={isAnimated && isCurrent}
              isFilled={isFilled}
              className={cn(
                'mb-0.5 min-h-0 w-full flex-1',
                row.isNext && 'ring-2 ring-primary',
                isFilled && row.passed && !isCurrent && !row.isNext && 'opacity-60',
              )}
            />
            <Text
              size="xs"
              tone={rowTone(row, isFilled)}
              weight={row.isNext ? 'semibold' : 'normal'}
              className={cn('max-w-full truncate', NARROW_NAME)}
            >
              {row.name}
            </Text>
            <Text size="sm" weight="semibold" tone={rowTone(row, isFilled)} numeric dir="ltr" data-part="time">
              {row.time}
            </Text>
            <div className="flex h-5 w-full flex-col justify-center [@container(max-height:6.9rem)]:hidden">
              {row.isNext && (
                <Badge size="xs" tone="primary" className={cn('whitespace-nowrap', badgePlace(index, count))}>
                  <Countdown view={view} />
                </Badge>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
