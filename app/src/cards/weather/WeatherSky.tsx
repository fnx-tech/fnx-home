import { cn } from '@fenix/ui';
import { type ReactNode, useId } from 'react';
import type { SkyWeather } from './conditions';
import type { SkyPhase, WeatherSkyScene } from './weatherScene';

/** Each phase's sky, top to bottom, from the brand's soft palette roles: pale by day in light mode, deep in dark mode. */
const PHASE_SKY: Record<SkyPhase, string> = {
  night: 'from-palette-indigo-soft via-palette-indigo-soft to-palette-violet-soft',
  dawn: 'from-palette-violet-soft via-palette-rose-soft to-palette-orange-soft',
  day: 'from-palette-sky-soft via-palette-sky-soft/70 to-palette-sky-soft/35',
  dusk: 'from-palette-indigo-soft via-palette-rose-soft to-palette-orange-soft',
};

/** The grey laid over the sky by each kind of weather; a clear or lightly clouded sky has none. */
const VEIL: Partial<Record<SkyWeather, string>> = {
  overcast: 'bg-surface-inset/55',
  fog: 'bg-surface-inset/60',
  drizzle: 'bg-surface-inset/55',
  rain: 'bg-surface-inset/65',
  snow: 'bg-surface-inset/50',
  storm: 'bg-text-muted/20',
};

interface Cloud {
  /** The cloud's middle as a share of the width, how far it sits down into the band (of 12), and its size (1 is 48 wide). */
  x: number;
  hang: number;
  scale: number;
  /** Seconds for one slow drift there and back. */
  drift: number;
}

const FEW: Cloud[] = [{ x: 0.68, hang: 0, scale: 0.8, drift: 110 }];
const PARTLY: Cloud[] = [
  { x: 0.62, hang: 0.5, scale: 1, drift: 120 },
  { x: 0.3, hang: 0, scale: 0.75, drift: 95 },
];
const COVERED: Cloud[] = [
  { x: 0.1, hang: 0.5, scale: 1.2, drift: 130 },
  { x: 0.36, hang: 1, scale: 1.3, drift: 150 },
  { x: 0.62, hang: 0, scale: 1.15, drift: 115 },
  { x: 0.88, hang: 1, scale: 1.25, drift: 100 },
];

/** The clouds of each kind of weather; fog draws bands instead. */
const CLOUDS: Record<SkyWeather, Cloud[]> = {
  clear: [],
  few: FEW,
  partly: PARTLY,
  overcast: COVERED,
  fog: [],
  drizzle: COVERED,
  rain: COVERED,
  snow: COVERED,
  storm: COVERED,
};

/**
 * One cloud seen from below, hanging from the top edge: puffs as [x, y, radius] about its middle, cut by the edge, so
 * only their round undersides show. One path, so where puffs overlap the colour is laid once.
 */
const CLOUD_PUFFS: readonly (readonly [number, number, number])[] = [
  [-16, -1, 6],
  [-7, 0, 8.5],
  [4, -1, 9],
  [14, 0, 6.5],
  [22, -2, 4.5],
];
const CLOUD_PATH = CLOUD_PUFFS.map(([x, y, r]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`).join('');

/** Stars as [x, y, radius] in shares of the box (radius in drawing units), spread over the upper sky. */
const STARS: readonly (readonly [number, number, number])[] = [
  [0.06, 0.12, 1.1],
  [0.16, 0.34, 0.8],
  [0.24, 0.08, 1.3],
  [0.31, 0.46, 0.7],
  [0.38, 0.22, 0.9],
  [0.47, 0.06, 0.8],
  [0.53, 0.36, 1.2],
  [0.61, 0.15, 0.7],
  [0.68, 0.52, 0.9],
  [0.74, 0.06, 1.1],
  [0.82, 0.3, 0.8],
  [0.9, 0.12, 1.3],
  [0.95, 0.44, 0.7],
  [0.11, 0.58, 0.7],
  [0.43, 0.6, 0.8],
  [0.86, 0.62, 0.7],
];

/** Drops and flakes as [x, y] shares of the box, under the clouds. */
const DROPS: readonly (readonly [number, number])[] = [
  [0.05, 0.42],
  [0.12, 0.7],
  [0.19, 0.5],
  [0.26, 0.84],
  [0.32, 0.4],
  [0.38, 0.64],
  [0.45, 0.48],
  [0.51, 0.8],
  [0.57, 0.38],
  [0.63, 0.6],
  [0.7, 0.46],
  [0.76, 0.76],
  [0.82, 0.54],
  [0.88, 0.36],
  [0.94, 0.68],
  [0.08, 0.9],
  [0.6, 0.92],
  [0.35, 0.94],
];

/** Moves its parent group by `by` and back, forever: transform only (UI-B2a), seconds long. */
function Drift({ by, seconds, begin = 0 }: { by: string; seconds: number; begin?: number }) {
  return (
    <animateTransform
      attributeName="transform"
      type="translate"
      additive="sum"
      values={`0 0;${by};0 0`}
      dur={`${seconds}s`}
      begin={`${-begin}s`}
      repeatCount="indefinite"
    />
  );
}

/** Lets its parent fall by `by` while it fades in and out, forever: rain and snow. Transform and opacity only (UI-B2a). */
function Fall({ by, seconds, begin }: { by: string; seconds: number; begin: number }) {
  return (
    <>
      <animateTransform
        attributeName="transform"
        type="translate"
        additive="sum"
        values={`0 0;${by}`}
        dur={`${seconds}s`}
        begin={`${-begin}s`}
        repeatCount="indefinite"
      />
      <animate attributeName="opacity" values="0;1;0" dur={`${seconds}s`} begin={`${-begin}s`} repeatCount="indefinite" />
    </>
  );
}

/**
 * One body hung in the band at `x`, a share of the width; the band is left to right in every language. Its drawing
 * units are the band's: 12 high, the body's middle at 0, so it stays round whatever the card's width.
 */
function BandBody({
  x,
  className,
  viewBox,
  kind,
  children,
}: {
  x: number;
  className: string;
  viewBox: string;
  kind: string;
  children: ReactNode;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      className={cn('absolute top-0 block h-3', className)}
      style={{ insetInlineStart: `${x * 100}%` }}
      data-sky-body={kind}
    >
      {children}
    </svg>
  );
}

interface WeatherSkyProps {
  scene: WeatherSkyScene;
  /** The card's size in cells, so the drawing keeps its shape at every size. */
  w: number;
  h: number;
  /** False draws the still scene: no animation is rendered at all. */
  isAnimated: boolean;
}

/**
 * The card's own sky, behind the content: the colour of the hour, the stars, the weather's veil, fog, rain or snow, and
 * a band along the top edge holding the sun or the moon at its place in the day and the clouds. Drawn from brand
 * roles only (soft palette roles for the sky, the card and text roles for the bodies), so the text keeps its contrast
 * in light and dark and in every style.
 */
export function WeatherSky({ scene, w, h, isAnimated }: WeatherSkyProps) {
  const prefix = `weather-sky${useId().replace(/\W/g, '')}`;
  const width = w * 80 - 16;
  const height = h * 80 - 16;
  const isHeavy = Boolean(VEIL[scene.weather]);
  const clouds = CLOUDS[scene.weather];
  const veil = VEIL[scene.weather];

  const { moon, sun } = scene;
  // The moon's dark side as a shadow disc slid across it: none at full, all of it at new; waxing lights the right side.
  const shadowShift = moon ? (moon.phase <= 0.5 ? -40 * moon.phase : 40 * (1 - moon.phase)) : 0;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      data-sky-phase={scene.blend < 0.5 ? scene.from : scene.to}
      data-sky-weather={scene.weather}
      data-sky-motion={isAnimated ? 'moving' : 'still'}
    >
      <div className={cn('absolute inset-0 bg-linear-to-b', PHASE_SKY[scene.from])} />
      <div
        className={cn('absolute inset-0 bg-linear-to-b transition-opacity duration-1000', PHASE_SKY[scene.to])}
        style={{ opacity: scene.blend }}
      />
      {veil && <div className={cn('absolute inset-0', veil)} />}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 block size-full [mask-image:linear-gradient(to_bottom,black_0%,black_30%,transparent_55%)]"
      >
        {scene.stars > 0 && (
          <g opacity={scene.stars} className="fill-palette-indigo/55 dark:fill-text/75">
            {STARS.map(([x, y, r], index) => (
              <circle key={`${x}-${y}`} cx={x * width} cy={y * height} r={r}>
                {isAnimated && index % 3 === 0 && (
                  <animate
                    attributeName="opacity"
                    values="1;0.3;1"
                    dur={`${5 + (index % 4)}s`}
                    begin={`${-index}s`}
                    repeatCount="indefinite"
                  />
                )}
              </circle>
            ))}
          </g>
        )}

        {scene.weather === 'fog' &&
          [0.3, 0.48, 0.66, 0.84].map((y, index) => (
            <g key={y}>
              <rect
                x={(index % 2 ? 0.2 : -0.05) * width}
                y={y * height}
                width={0.85 * width}
                height={6}
                rx={3}
                className="fill-surface/60 dark:fill-text/10"
              />
              {isAnimated && <Drift by={`${index % 2 ? -14 : 14} 0`} seconds={40 + index * 6} />}
            </g>
          ))}

        {(scene.weather === 'rain' || scene.weather === 'drizzle' || scene.weather === 'storm') && (
          <g className="stroke-palette-blue/40 dark:stroke-palette-sky/45" strokeWidth={1} strokeLinecap="round">
            {[0, 1, 2].map((group) => (
              <g key={group}>
                {DROPS.filter((_, index) => index % 3 === group && (scene.weather !== 'drizzle' || index % 2 === 0)).map(([x, y]) => (
                  <line
                    key={`${x}-${y}`}
                    x1={x * width}
                    y1={y * height}
                    x2={x * width - 2}
                    y2={y * height + (scene.weather === 'drizzle' ? 4 : 8)}
                  />
                ))}
                {isAnimated && <Fall by="-4 14" seconds={2.4} begin={group * 0.8} />}
              </g>
            ))}
          </g>
        )}

        {scene.weather === 'snow' && (
          <g className="fill-palette-sky/50 dark:fill-text/60">
            {[0, 1, 2].map((group) => (
              <g key={group}>
                {DROPS.filter((_, index) => index % 3 === group).map(([x, y]) => (
                  <circle key={`${x}-${y}`} cx={x * width} cy={y * height} r={1.4} />
                ))}
                {isAnimated && <Fall by="4 14" seconds={7} begin={group * 2.3} />}
              </g>
            ))}
          </g>
        )}
      </svg>

      {/* The frame's top padding (`p-3` in WeatherCard.tsx), the one strip with no text in every size and language. */}
      <div dir="ltr" className="absolute inset-x-0 top-0 h-3 overflow-hidden" data-sky-band="">
        {moon && (
          <BandBody x={moon.x} className="-ms-12 w-24" viewBox="-48 0 96 12" kind="moon">
            <defs>
              <filter id={`${prefix}-moon-light`} x="-50%" y="-100%" width="200%" height="300%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
              <mask id={`${prefix}-lit`}>
                <circle cy={-4} r={10} fill="white" />
                <circle cx={shadowShift} cy={-4} r={10.5} fill="black" />
              </mask>
            </defs>
            <g opacity={isHeavy ? 0.35 : 1}>
              <ellipse cy={-3} rx={34} ry={8} filter={`url(#${prefix}-moon-light)`} className="fill-palette-indigo/12 dark:fill-text/8" />
              <circle cy={-4} r={10} className="fill-palette-indigo/10 dark:fill-text/8" />
              <circle
                cy={-4}
                r={10}
                mask={`url(#${prefix}-lit)`}
                className="fill-surface/90 stroke-palette-indigo/25 dark:fill-text/70 dark:stroke-none"
                strokeWidth={0.6}
              />
            </g>
          </BandBody>
        )}

        {sun && (
          <BandBody x={sun.x} className="-ms-12 w-24" viewBox="-48 0 96 12" kind="sun">
            <defs>
              <filter id={`${prefix}-sun-light`} x="-50%" y="-100%" width="200%" height="300%">
                <feGaussianBlur stdDeviation="3" />
              </filter>
            </defs>
            <g opacity={isHeavy ? 0.4 : 1}>
              <ellipse
                cy={-3}
                rx={38}
                ry={9}
                filter={`url(#${prefix}-sun-light)`}
                className={sun.isLow ? 'fill-palette-orange/25' : 'fill-palette-yellow/25'}
              />
              <circle cy={-5} r={12} className={sun.isLow ? 'fill-palette-orange/75' : 'fill-palette-yellow/85'} />
            </g>
          </BandBody>
        )}

        {clouds.map((cloud) => (
          <BandBody key={cloud.x} x={cloud.x} className="-ms-14 w-28" viewBox="-56 0 112 12" kind="cloud">
            <g transform={`translate(0 ${cloud.hang}) scale(${cloud.scale})`}>
              <path d={CLOUD_PATH} className={isHeavy ? 'fill-text-muted/15 dark:fill-text/10' : 'fill-surface/65 dark:fill-text/8'} />
              {isAnimated && <Drift by="12 0" seconds={cloud.drift} begin={cloud.drift * cloud.x} />}
            </g>
          </BandBody>
        ))}
      </div>
    </div>
  );
}
