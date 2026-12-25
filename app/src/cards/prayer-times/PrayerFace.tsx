import { cn } from '@fenix/ui';
import type { ReactNode } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { directionOf } from '../../platform/language/languages';
import type { PrayerId } from './compute';

/** Each prayer's light, from the brand's soft palette roles: night at both ends, dawn, the high sun, the warm afternoon, dusk. */
const LIGHT: Record<PrayerId, string> = {
  fajr: '--palette-indigo-soft',
  sunrise: '--palette-orange-soft',
  dhuhr: '--palette-sky-soft',
  asr: '--palette-yellow-soft',
  maghrib: '--palette-rose-soft',
  isha: '--palette-indigo-soft',
};

const ORDER: readonly PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** The wash's strength over the card fill: the most that keeps every text tone AA on every brand, light and dark. */
const STRENGTH = 0.45;

const light = (prayer: PrayerId, strength = STRENGTH) => `rgb(var(${LIGHT[prayer]}) / ${strength})`;

/**
 * The day's light running across the card in reading order, each prayer's colour under its own column (the row and the
 * detailed sizes); the next prayer alone fades in from the start edge in the smallest size.
 */
function washOf(size: string, next: PrayerId, rtl: boolean): string {
  const end = rtl ? 'to left' : 'to right';
  if (size === '2x1') return `linear-gradient(${end}, ${light(next)}, ${light(next, 0)} 85%)`;
  const stops = ORDER.map((prayer, index) => `${light(prayer)} ${((index + 0.5) / ORDER.length) * 100}%`);
  return `linear-gradient(${end}, ${stops.join(', ')})`;
}

/** The padding by the box's real pixels, so a compact box keeps room for its content: the roomy padding returns from 7 rem wide (2x1), 22.5 rem wide and 3.5 rem high (6x1), 22.5 rem wide and 7 rem high (6x2). */
const PADDING: Record<string, string> = {
  '2x1': 'px-2 py-1 [@container(min-width:7rem)]:px-4',
  '6x1': 'px-2 py-1 [@container(min-width:22.5rem)]:px-5 [@container(min-height:3.5rem)]:py-2',
  '6x2': 'p-1 [@container(min-width:22.5rem)]:px-3 [@container(min-height:7rem)]:py-3',
};

interface PrayerFaceProps {
  box: CardBox;
  size: string;
  /** The next prayer, whose light fills the smallest size. */
  next: PrayerId;
  children: ReactNode;
}

/**
 * The card's own face: a capsule in the one-row sizes and a deep-cornered tile at 6x2, the cards group's corners so every
 * Fenix style shapes it, filled with the day's light over the card colour. Under Solid the platform draws a Card instead and
 * this face steps aside; under Transparent only its outline stays; under Colour the picked colour (the visitor's own, B1 a2,
 * FT-C7 b) replaces the fill and the light.
 */
export function PrayerFace({ box, size, next, children }: PrayerFaceProps) {
  if (box.surface === 'solid') return <div className="h-full w-full [container-type:size]">{children}</div>;
  const fill = box.surface === 'transparent' ? 'none' : box.surface === 'color' ? 'colour' : 'own';
  const tall = size === '6x2';
  return (
    <div className="relative isolate h-full w-full [container-type:size]">
      <div
        aria-hidden="true"
        data-part="surface"
        data-surface-fill={fill}
        style={fill === 'colour' ? { backgroundColor: box.surfaceColor } : undefined}
        className={cn(
          'pointer-events-none absolute inset-0 z-[-1] overflow-hidden border border-cards-line',
          tall ? 'rounded-cards-2xl' : 'rounded-cards-3xl',
          fill === 'own' && 'bg-cards-surface shadow-surface',
          fill === 'colour' && 'shadow-surface',
        )}
      >
        {fill === 'own' && (
          <div
            data-part="wash"
            className="absolute inset-0"
            style={{ backgroundImage: washOf(size, next, directionOf(box.language) === 'rtl') }}
          />
        )}
      </div>
      <div className={cn('h-full w-full', PADDING[size] ?? PADDING['6x1'])}>{children}</div>
    </div>
  );
}
