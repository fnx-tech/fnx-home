import { cn } from '@fenix/ui';
import { useId } from 'react';
import { SKY_AFTERNOON_WASH, SKY_PHASE_GRADIENT, type SkyPhase } from '../../platform/sky/skyPalette';
import type { PrayerId } from './compute';

/** The drawing is 60 by 40 units, cut to the tile's shape; the horizon sits low across it. */
const WIDTH = 60;
const HEIGHT = 40;
const HORIZON = 32;

/** Each prayer's sky, from the shared phases (`platform/sky`); Asr adds a warm wash over the day. */
const SKY: Record<PrayerId, SkyPhase> = {
  fajr: 'night',
  sunrise: 'dawn',
  dhuhr: 'day',
  asr: 'day',
  maghrib: 'dusk',
  isha: 'night',
};

/** Stars as [x, y, radius] in drawing units: a few fading ones at Fajr, the full night at Isha. */
const FAJR_STARS: readonly (readonly [number, number, number])[] = [
  [7, 6, 0.6],
  [19, 3.5, 0.5],
  [33, 8, 0.45],
  [46, 4.5, 0.6],
  [54, 11, 0.45],
];
const ISHA_STARS: readonly (readonly [number, number, number])[] = [
  [5, 5, 0.7],
  [12, 14, 0.5],
  [18, 4, 0.6],
  [24, 21, 0.45],
  [27, 9, 0.7],
  [33, 3, 0.5],
  [52, 6, 0.6],
  [55, 18, 0.5],
  [8, 24, 0.45],
  [47, 24, 0.5],
];

/** The eight short rays of the high sun, as angles in degrees. */
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** The scene's slow loops: the body rises and settles, its glow breathes, the stars twinkle. Transform and opacity only (UI-B2a). */
function motionStyle(prefix: string): string {
  return `
@keyframes ${prefix}-rise { from { transform: translateY(0); } to { transform: translateY(-8%); } }
@keyframes ${prefix}-breathe { from { opacity: 0.65; transform: scale(0.94); } to { opacity: 1; transform: scale(1.06); } }
@keyframes ${prefix}-twinkle { from { opacity: 1; } to { opacity: 0.3; } }
.${prefix}-rise { transform-box: fill-box; transform-origin: center; animation: ${prefix}-rise 9s ease-in-out infinite alternate; }
.${prefix}-breathe { transform-box: fill-box; transform-origin: center; animation: ${prefix}-breathe 7s ease-in-out infinite alternate; }
.${prefix}-twinkle { animation: ${prefix}-twinkle 5s ease-in-out infinite alternate; }
@media (prefers-reduced-motion: reduce) { .${prefix}-rise, .${prefix}-breathe, .${prefix}-twinkle { animation: none; } }
`;
}

interface PrayerSceneProps {
  prayer: PrayerId;
  /** True for the current prayer only, and never in a preview or under reduced motion: the scene moves gently. */
  isAnimated: boolean;
  /** False under the Transparent and Colour surfaces: no sky fill, only the sun, moon, stars, glow and horizon. */
  isFilled: boolean;
  className?: string;
}

/**
 * One prayer's small sky, drawn in SVG from theme tokens and hidden from screen readers: Fajr's first light, the sun
 * on the horizon at sunrise, high at Dhuhr, lower and warm at Asr, setting at Maghrib, and the moon and stars at Isha.
 */
export function PrayerScene({ prayer, isAnimated, isFilled, className }: PrayerSceneProps) {
  const prefix = `prayer-sky${useId().replace(/\W/g, '')}`;
  const glow = `url(#${prefix}-glow)`;
  const aboveHorizon = `url(#${prefix}-above)`;
  const rise = isAnimated ? `${prefix}-rise` : undefined;
  const breathe = isAnimated ? `${prefix}-breathe` : undefined;
  const twinkle = (index: number) => (isAnimated && index % 2 === 0 ? `${prefix}-twinkle` : undefined);
  const stars = prayer === 'fajr' ? FAJR_STARS : prayer === 'isha' ? ISHA_STARS : [];

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none relative overflow-hidden rounded-md', className)}
      data-prayer-scene={prayer}
      data-sky-motion={isAnimated ? 'moving' : 'still'}
      data-sky-fill={isFilled ? 'sky' : 'none'}
    >
      {isFilled && <div className={cn('absolute inset-0 bg-linear-to-b', SKY_PHASE_GRADIENT[SKY[prayer]])} />}
      {isFilled && prayer === 'asr' && <div className={cn('absolute inset-0 bg-linear-to-b', SKY_AFTERNOON_WASH)} />}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 block size-full"
      >
        {isAnimated && <style>{motionStyle(prefix)}</style>}
        <defs>
          <filter id={`${prefix}-glow`} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <clipPath id={`${prefix}-above`}>
            <rect width={WIDTH} height={HORIZON} />
          </clipPath>
          {prayer === 'isha' && (
            <mask id={`${prefix}-lit`}>
              <circle r={4.6} fill="white" />
              <circle cx={2.4} cy={-1.2} r={4.2} fill="black" />
            </mask>
          )}
        </defs>

        {stars.length > 0 && (
          <g className={prayer === 'fajr' ? 'fill-palette-indigo/55 dark:fill-text/55' : 'fill-palette-indigo/60 dark:fill-text/80'}>
            {stars.map(([x, y, r], index) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={r}
                className={twinkle(index)}
                style={isAnimated ? { animationDelay: `${-index * 1.3}s` } : undefined}
              />
            ))}
          </g>
        )}

        {prayer === 'fajr' && (
          <g className={breathe}>
            <ellipse cx={30} cy={HORIZON + 1} rx={30} ry={6} filter={glow} className="fill-palette-rose/35" />
            <ellipse cx={30} cy={HORIZON + 1} rx={16} ry={3} filter={glow} className="fill-palette-orange/60" />
          </g>
        )}

        {prayer === 'sunrise' && (
          <g clipPath={aboveHorizon}>
            <circle cx={30} cy={HORIZON} r={13} filter={glow} className={cn('fill-palette-orange/35', breathe)} />
            <g className={rise}>
              <circle cx={30} cy={HORIZON + 1} r={5.5} className="fill-palette-orange/75" />
            </g>
          </g>
        )}

        {prayer === 'dhuhr' && (
          <g transform="translate(30 12)">
            <circle r={12} filter={glow} className={cn('fill-palette-yellow/40', breathe)} />
            <g className="stroke-palette-yellow/70" strokeWidth={0.9} strokeLinecap="round">
              {RAYS.map((angle) => (
                <line key={angle} x1={0} y1={-7.2} x2={0} y2={-9.4} transform={`rotate(${angle})`} />
              ))}
            </g>
            <g className={rise}>
              <circle r={4.8} className="fill-palette-yellow/85" />
            </g>
          </g>
        )}

        {prayer === 'asr' && (
          <g transform="translate(41 20)">
            <circle r={12} filter={glow} className={cn('fill-palette-orange/30', breathe)} />
            <g className={rise}>
              <circle r={4.6} className="fill-palette-yellow/80 stroke-palette-orange/50" strokeWidth={0.8} />
            </g>
          </g>
        )}

        {prayer === 'maghrib' && (
          <>
            <ellipse cx={30} cy={HORIZON} rx={28} ry={8} filter={glow} className={cn('fill-palette-rose/40', breathe)} />
            <g className="stroke-palette-rose/45 dark:stroke-palette-orange/35" strokeWidth={0.8} strokeLinecap="round">
              <line x1={8} y1={20} x2={24} y2={20} />
              <line x1={36} y1={24} x2={54} y2={24} />
            </g>
            <g clipPath={aboveHorizon}>
              <g className={rise}>
                <circle cx={30} cy={HORIZON + 2} r={6.5} className="fill-palette-orange/75" />
              </g>
            </g>
          </>
        )}

        {prayer === 'isha' && (
          <g transform="translate(42 12)">
            <circle r={10} filter={glow} className={cn('fill-palette-indigo/20 dark:fill-text/12', breathe)} />
            <g className={rise}>
              <circle
                r={4.6}
                mask={`url(#${prefix}-lit)`}
                className="fill-surface/90 stroke-palette-indigo/25 dark:fill-text/70 dark:stroke-none"
                strokeWidth={0.5}
              />
            </g>
          </g>
        )}

        <line x1={0} y1={HORIZON} x2={WIDTH} y2={HORIZON} strokeWidth={0.5} className="stroke-text/15" />
      </svg>
    </div>
  );
}
