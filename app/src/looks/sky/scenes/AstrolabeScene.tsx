import { INK, oklchOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import type { ArcPoint, SceneProps } from './sceneProps';

const RING = 760;

const STARS: readonly (readonly [number, number, number])[] = [
  [180, 140, 2],
  [240, 190, 1.5],
  [300, 170, 1.8],
  [360, 230, 1.6],
  [1180, 120, 2],
  [1240, 160, 1.6],
  [1310, 140, 1.8],
  [1360, 200, 1.5],
  [1300, 230, 1.4],
  [640, 90, 1.4],
  [820, 60, 1.8],
  [980, 110, 1.3],
  [520, 300, 1.2],
  [1480, 300, 1.3],
  [90, 320, 1.2],
];

const onRing = (share: number, radius: number): ArcPoint => {
  const angle = Math.PI - share * Math.PI;
  return [Math.cos(angle) * radius, -Math.sin(angle) * radius];
};

/** Ticks every half hour of the twelve-hour arc, a long one every two hours. */
const TICKS = Array.from({ length: 49 }, (_, i) => {
  const [x1, y1] = onRing(i / 48, RING);
  const [x2, y2] = onRing(i / 48, RING - (i % 4 === 0 ? 22 : 10));
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
}).join('');

/** The hour marks on the ring: numbers only, so they need no words. */
export const HOUR_MARKS = [
  [0, '6'],
  [0.25, '9'],
  [0.5, '12'],
  [0.75, '15'],
  [1, '18'],
] as const;

/** The astrolabe: a line-drawn brass ring on a paper sky, the sun or moon riding it, palms on the horizon. */
export function AstrolabeScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, phase, progress } = state;
  const [rx, ry] = onRing(progress, RING);
  const x = 800 + rx;
  const y = 900 + ry;
  const isDark = phase === 'night' || phase === 'dusk';
  const starOpacity = phase === 'night' ? 1 : phase === 'dusk' ? 0.45 : 0;
  const halo = `url(#${idOf('halo')})`;
  return (
    <g color={oklchOf(isDark ? INK.lineLight : INK.lineDark)}>
      <defs>
        <radialGradient id={idOf('halo')}>
          <stop offset="0" stopColor={oklchOf(INK.halo)} stopOpacity="0.9" />
          <stop offset="1" stopColor={oklchOf(INK.halo)} stopOpacity="0" />
        </radialGradient>
      </defs>
      {starOpacity > 0 && (
        <g data-sky-part="stars" opacity={starOpacity}>
          <g fill={oklchOf(INK.star)}>
            {STARS.map(([cx, cy, r], i) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r}>
                {isAnimated && <SkyTwinkle seconds={3 + (i % 4)} delay={(i * 0.7) % 3} />}
              </circle>
            ))}
          </g>
          <g stroke={oklchOf(INK.star, 0.35)} strokeWidth="1" fill="none">
            <path d="M180 140L240 190L300 170L360 230" />
            <path d="M1180 120L1240 160L1310 140L1360 200L1300 230L1240 160" />
          </g>
        </g>
      )}
      <g transform="translate(800 900)" stroke="currentColor" fill="none">
        <circle r={RING} strokeWidth="1.2" opacity="0.55" />
        <circle r={RING - 32} strokeWidth="0.7" opacity="0.35" />
        <path d={TICKS} strokeWidth="1" opacity="0.6" />
        <g stroke="none" fill="currentColor" textAnchor="middle" opacity="0.7" fontSize="22">
          {HOUR_MARKS.map(([share, label]) => {
            const [tx, ty] = onRing(share, RING - 48);
            return (
              <text key={label} x={tx.toFixed(1)} y={(ty + 7).toFixed(1)}>
                {label}
              </text>
            );
          })}
        </g>
        <path d="M-700 0 A 700 330 0 0 1 700 0" strokeWidth="0.7" opacity="0.28" />
        <path d="M-640 0 A 640 520 0 0 1 640 0" strokeWidth="0.7" opacity="0.22" />
      </g>
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="110" fill={halo} />
          <circle r="26" fill={oklchOf(INK.sunPale)} />
          <circle r="36" stroke="currentColor" strokeWidth="1" fill="none" />
          <path
            d="M0 -48v-14M0 48v14M-48 0h-14M48 0h14M34 34l10 10M-34 -34l-10 -10M34 -34l10 -10M-34 34l-10 10"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="70" fill={halo} opacity="0.35" />
          <path d="M8 -26a27 27 0 1 0 18 46 23 23 0 1 1 -18 -46z" fill={oklchOf(INK.moonPale)} />
          <circle r="36" stroke="currentColor" strokeWidth="0.8" opacity="0.6" fill="none" />
        </g>
      )}
      <g stroke="currentColor" fill="none">
        <path d="M0 902H1600" strokeWidth="1.2" />
        <path d="M0 930C300 918 600 940 900 926S1400 920 1600 932" strokeWidth="0.8" opacity="0.5" />
        <g strokeWidth="1.4">
          <path d="M1388 902c-4-80 4-170 22-238" />
          <path d="M1393 860l10-4M1392 820l12-4M1394 780l12-4M1398 740l12-4M1402 700l11-4" />
          <path d="M1410 664c-40-18-86-10-120 20M1410 664c-30-34-80-44-118-32M1410 664c4-44-18-80-46-98M1410 664c34-30 84-30 118-6M1410 664c40-6 82 14 104 46M1410 664c22 6 40 28 46 56" />
          <path d="M1290 684l-6-12M1312 676l-6-12M1334 670l-4-12M1300 634l-10-6M1326 634l-8-8M1352 640l-6-8M1388 590l-12-2M1396 614l-12-4M1460 650l6-12M1490 656l8-10M1512 680l10-6M1470 690l12 0M1490 708l12 4" />
          <path d="M1212 902c2-46-2-92-12-132" />
          <path d="M1200 770c-26-8-54 0-74 18M1200 770c-16-22-46-30-70-22M1200 770c6-26-4-50-22-62M1200 770c22-16 52-14 72 2M1200 770c24 0 48 12 60 32" />
        </g>
      </g>
      {isDay && phase !== 'dusk' && (
        <g data-sky-part="birds" stroke="currentColor" strokeWidth="1.6" fill="none">
          {isAnimated && <SkyDrift by="1400 -60" seconds={50} />}
          <path d="M200 300q10-9 20 0q10-9 20 0" />
          <path d="M250 276q8-7 16 0q8-7 16 0" />
          <path d="M168 270q7-6 14 0q7-6 14 0" />
        </g>
      )}
      {isDay && (
        <g data-sky-part="birds" stroke="currentColor" strokeWidth="1.4" fill="none">
          <path d="M1300 676q8-10 18-6q6 2 6 8l8-1-8 4q-4 8-16 6q-6-2-8-11z" />
          <circle cx="1320" cy="672" r="1" fill="currentColor" />
        </g>
      )}
      {phase === 'night' && (
        <g data-sky-part="owl" transform="translate(1214 742)">
          <g stroke="currentColor" strokeWidth="1.4" fill="none">
            <path d="M-16 -18l4 8M16 -18l-4 8" />
            <path d="M-14 -10c-6 10-6 30 0 40h28c6-10 6-30 0-40z" />
            <path d="M-8 30v6M8 30v6" />
            <path d="M-3 0l3 5 3-5" />
          </g>
          <g>
            {isAnimated && <SkyTwinkle seconds={6} delay={2} low={0} />}
            <circle cx="-6" cy="-4" r="5" fill={oklchOf(INK.owlEye)} />
            <circle cx="6" cy="-4" r="5" fill={oklchOf(INK.owlEye)} />
            <circle cx="-6" cy="-4" r="2" fill={oklchOf(INK.owlPupil)} />
            <circle cx="6" cy="-4" r="2" fill={oklchOf(INK.owlPupil)} />
          </g>
        </g>
      )}
    </g>
  );
}
