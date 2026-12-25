import { INK, oklchOf, silhouetteOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import type { ArcPoint, SceneProps } from './sceneProps';

const STARS: readonly (readonly [number, number, number])[] = [
  [120, 80, 1.8],
  [300, 160, 1.3],
  [460, 60, 2],
  [640, 140, 1.2],
  [820, 50, 1.7],
  [980, 170, 1.3],
  [1140, 80, 2],
  [1300, 150, 1.4],
  [1460, 70, 1.8],
  [1560, 220, 1.2],
  [220, 300, 1.1],
  [560, 280, 1.3],
  [1040, 300, 1.1],
  [1400, 320, 1.2],
];

const SHIMMER = [
  'M200 840h90M520 868h60M900 852h120M1260 880h70',
  'M90 910h60M420 930h110M760 900h70M1120 940h90M1460 912h80',
  'M300 970h80M640 960h60M1000 980h100M1360 966h60',
];

/** Small palms along the far bank: [x, scale]. Each is a trunk and two crowns of fronds. */
const GROVE = (
  [
    [300, 0.8],
    [380, 0.6],
    [470, 0.9],
    [720, 0.7],
    [790, 1],
    [1030, 0.65],
    [1110, 0.85],
    [1180, 0.7],
    [1420, 0.9],
    [1500, 0.6],
  ] as const
).flatMap(([x, s]) => {
  const h = 70 * s;
  const top = 768 - h;
  const tip = x + 2 * s;
  const n = (v: number) => (v * s).toFixed(1);
  return [
    `M${x} 770l${n(2)} -${h.toFixed(1)} ${n(3)} ${h.toFixed(1)}z`,
    `M${tip} ${top}c-${n(24)} -${n(4)} -${n(40)} ${n(8)} -${n(46)} ${n(18)} ${n(14)} -${n(8)} ${n(30)} -${n(11)} ${n(46)} -${n(10)} ${n(16)} -${n(1)} ${n(32)} ${n(2)} ${n(46)} ${n(10)} -${n(6)} -${n(10)} -${n(22)} -${n(22)} -${n(46)} -${n(18)}z`,
    `M${tip} ${top}c-${n(12)} -${n(14)} -${n(28)} -${n(14)} -${n(36)} -${n(12)} ${n(13)} ${n(2)} ${n(25)} ${n(6)} ${n(36)} ${n(12)} ${n(11)} -${n(6)} ${n(23)} -${n(10)} ${n(36)} -${n(12)} -${n(8)} -${n(2)} -${n(24)} -${n(2)} -${n(36)} ${n(12)}z`,
  ];
});

const arc = (progress: number, height: number): ArcPoint => [200 + progress * 1200, 790 - height * 620];

/** The Tigris: the sun or moon over the river, its light on the water, a palm grove on the far bank in silhouette. */
export function TigrisScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, phase, progress, height, colours } = state;
  const [x, y] = arc(progress, height);
  const silhouette = oklchOf(silhouetteOf(colours[1]));
  const starOpacity = phase === 'night' ? 1 : phase === 'dusk' ? 0.4 : 0;
  return (
    <g>
      <defs>
        <linearGradient id={idOf('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={oklchOf(colours[2])} />
          <stop offset="0.5" stopColor={oklchOf(colours[1])} />
          <stop offset="1" stopColor={oklchOf(colours[0])} />
        </linearGradient>
        <radialGradient id={idOf('glow')}>
          <stop offset="0" stopColor={oklchOf(INK.sunGlowCore)} />
          <stop offset="0.25" stopColor={oklchOf(INK.sunGlowMid)} stopOpacity="0.7" />
          <stop offset="1" stopColor={oklchOf(INK.sunGlowEdge)} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={idOf('moonGlow')}>
          <stop offset="0" stopColor={oklchOf(INK.moonPale)} />
          <stop offset="0.3" stopColor={oklchOf(INK.moonGlowEdge)} stopOpacity="0.35" />
          <stop offset="1" stopColor={oklchOf(INK.moonGlowEdge)} stopOpacity="0" />
        </radialGradient>
        <filter id={idOf('soft')}>
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>
      {starOpacity > 0 && (
        <g data-sky-part="stars" opacity={starOpacity} fill={oklchOf(INK.star)}>
          {STARS.map(([cx, cy, r]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="260" fill={`url(#${idOf('glow')})`} opacity="0.55" />
          <circle r="58" fill={oklchOf(INK.sunRiver)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="180" fill={`url(#${idOf('moonGlow')})`} />
          <circle r="34" fill={oklchOf(INK.moonHalo)} />
          <circle cx="-9" cy="-6" r="6" fill={oklchOf(INK.moonCrater)} />
          <circle cx="10" cy="8" r="4" fill={oklchOf(INK.moonCrater)} />
        </g>
      )}
      <rect y="800" width="1600" height="200" fill={`url(#${idOf('water')})`} />
      <ellipse
        cx={x.toFixed(1)}
        cy="900"
        rx="40"
        ry="110"
        fill={oklchOf(isDay ? INK.sunPath : INK.moonPath)}
        opacity={isDay ? 0.25 + 0.45 * (1 - height) : 0.18}
        filter={`url(#${idOf('soft')})`}
      />
      <g stroke={oklchOf(INK.shimmer)} strokeWidth="2" strokeLinecap="round">
        {SHIMMER.map((d, i) => (
          <path key={d} d={d} opacity="0.5">
            {isAnimated && <SkyTwinkle seconds={4 + i} delay={i} low={0.1} />}
          </path>
        ))}
      </g>
      <g fill={silhouette}>
        <path d="M0 800V770C120 764 220 772 360 766S640 758 800 768 1180 760 1340 766 1520 772 1600 768V800z" />
        {GROVE.map((d) => (
          <path key={d} d={d} />
        ))}
        <path d="M130 1000c-2-170 6-360 34-530l18 3c-24 170-30 360-26 527z" />
        <g>
          {isAnimated && <SkyDrift by="4 2" seconds={8} isSwing />}
          <path d="M172 470c-70-30-150-10-200 40 60-36 130-40 200-30z" />
          <path d="M172 470c-40-60-110-80-170-66 64 4 120 30 170 72z" />
          <path d="M172 470c10-70 60-120 120-136-40 30-80 80-110 140z" />
          <path d="M172 470c60-40 150-40 210 0-64-20-140-16-200 14z" />
          <path d="M172 470c70 0 140 40 170 100-46-44-104-74-170-90z" />
          <path d="M172 470c-10 60-50 110-100 130 38-34 70-80 90-134z" />
          <circle cx="176" cy="486" r="10" />
          <circle cx="160" cy="492" r="9" />
          <circle cx="190" cy="494" r="8" />
        </g>
        {isDay && (
          <g data-sky-part="birds">
            <path d="M300 448q8-12 20-8q6 2 6 9l9-1-9 5q-4 8-18 6q-6-3-8-11z" />
          </g>
        )}
        {isDay && (
          <g data-sky-part="birds">
            {isAnimated && <SkyDrift by="1700 -40" seconds={55} />}
            <path d="M0 200q12-10 24 0q12-10 24 0q-12-5-24 2q-12-7-24-2z" />
            <path d="M60 170q9-8 18 0q9-8 18 0q-9-4-18 2q-9-6-18-2z" />
            <path d="M-40 160q8-7 16 0q8-7 16 0q-8-4-16 1q-8-5-16-1z" />
            <path d="M110 210q7-6 14 0q7-6 14 0q-7-3-14 1q-7-4-14-1z" />
          </g>
        )}
        {phase === 'night' && (
          <g data-sky-part="owl" transform="translate(236 452)">
            <ellipse rx="20" ry="26" />
            <path d="M-17 -22l6 10h-10zM17 -22l-6 10h10z" />
            <g>
              {isAnimated && <SkyTwinkle seconds={7} delay={3} low={0} />}
              <circle cx="-8" cy="-8" r="7" fill={oklchOf(INK.owlEye)} />
              <circle cx="8" cy="-8" r="7" fill={oklchOf(INK.owlEye)} />
              <circle cx="-8" cy="-8" r="3" fill={oklchOf(INK.owlPupil)} />
              <circle cx="8" cy="-8" r="3" fill={oklchOf(INK.owlPupil)} />
            </g>
          </g>
        )}
      </g>
    </g>
  );
}
