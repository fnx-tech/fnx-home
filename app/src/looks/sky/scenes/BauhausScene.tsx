import { BAUHAUS_INK, type Lch, mixLch, oklchOf, shadeOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import { arcPoint, moonLitPath } from './sceneParts';
import type { SceneProps } from './sceneProps';

const HORIZON = 820;
const ARC = { left: 180, right: 1420, base: HORIZON, rise: 600 };

/** Stars as small crosses on a loose grid: [x, y, size]. */
const STARS: readonly (readonly [number, number, number])[] = [
  [140, 130, 9],
  [330, 240, 6],
  [520, 110, 7],
  [700, 300, 5],
  [860, 160, 8],
  [1030, 260, 6],
  [1190, 120, 7],
  [1370, 230, 9],
  [1520, 140, 6],
  [250, 400, 5],
  [1460, 420, 5],
];

/** The twelve marks around the sun, turned slowly as one ring. */
const SUN_RING = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * 2 * Math.PI;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return `M${(c * 128).toFixed(1)} ${(s * 128).toFixed(1)}L${(c * 150).toFixed(1)} ${(s * 150).toFixed(1)}`;
}).join('');

/** A cloud of the poster: a bar with two discs on it. */
function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="-110" y="-20" width="220" height="40" rx="20" />
      <circle cx="-30" cy="-26" r="40" />
      <circle cx="38" cy="-14" r="28" />
    </g>
  );
}

/**
 * Bauhaus: a poster of flat shapes, a semicircle, a triangle, a tower and a quarter circle on one line, under a sun
 * that is a plain disc in a turning ring of marks, red low in the sky and saffron high. At night the shapes fall into
 * shade, the moon shows its real phase inside a drawn circle, the stars are small crosses and the lamp on the pole is lit.
 */
export function BauhausScene({ state, isAnimated }: SceneProps) {
  const { isDay, progress, height, darkness, moonPhase } = state;
  const [x, y] = arcPoint(progress, height, ARC);
  const paint = (colour: Lch) => oklchOf(shadeOf(colour, darkness * 0.75));
  const sun = oklchOf(mixLch(BAUHAUS_INK.sunLow, BAUHAUS_INK.sunHigh, height));
  const cloudOpacity = 1 - darkness * 0.85;
  return (
    <g>
      {darkness > 0.3 && (
        <g data-sky-part="stars" opacity={darkness} stroke={oklchOf(BAUHAUS_INK.star)} strokeWidth="2" strokeLinecap="round">
          {STARS.map(([sx, sy, size], i) => (
            <path key={`${sx}-${sy}`} d={`M${sx - size} ${sy}h${size * 2}M${sx} ${sy - size}v${size * 2}`}>
              {isAnimated && i % 3 === 0 && <SkyTwinkle seconds={6 + i} delay={i} low={0.25} />}
            </path>
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <g stroke={sun} strokeWidth="6" strokeLinecap="round" opacity="0.7">
            {isAnimated && <animateTransform attributeName="transform" type="rotate" values="0;360" dur="240s" repeatCount="indefinite" />}
            <path d={SUN_RING} />
          </g>
          <circle r="96" fill={sun} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="64" fill="none" stroke={oklchOf(BAUHAUS_INK.moonLine)} strokeWidth="3" opacity="0.7" />
          <path d={moonLitPath(64, moonPhase)} fill={oklchOf(BAUHAUS_INK.moon)} />
        </g>
      )}
      {cloudOpacity > 0.2 && (
        <g fill={oklchOf(BAUHAUS_INK.cloud)} opacity={cloudOpacity}>
          <g>
            {isAnimated && <SkyDrift by="90 0" seconds={80} isSwing />}
            <Cloud x={330} y={250} scale={1} />
          </g>
          <g>
            {isAnimated && <SkyDrift by="-70 0" seconds={110} isSwing />}
            <Cloud x={1120} y={170} scale={0.75} />
          </g>
        </g>
      )}
      <path d={`M100 ${HORIZON}a280 280 0 0 1 560 0z`} fill={paint(BAUHAUS_INK.slate)} />
      <path d={`M470 ${HORIZON}a110 110 0 0 1 220 0z`} fill={paint(BAUHAUS_INK.ochre)} />
      <path d={`M720 ${HORIZON}L940 470L1160 ${HORIZON}z`} fill={paint(BAUHAUS_INK.charcoal)} />
      <rect x="1170" y="600" width="110" height="220" fill={paint(BAUHAUS_INK.ochre)} />
      <path d={`M1280 ${HORIZON}V630a190 190 0 0 1 190 190z`} fill={paint(BAUHAUS_INK.brick)} />
      <g data-sky-part="lamp">
        <path d={`M1510 ${HORIZON}V540`} stroke={oklchOf(BAUHAUS_INK.line)} strokeWidth="4" />
        {darkness > 0.5 && <circle cx="1510" cy="520" r="70" fill={oklchOf(BAUHAUS_INK.ochre)} opacity={0.18 * darkness} />}
        <circle cx="1510" cy="520" r="22" fill={darkness > 0.5 ? oklchOf(BAUHAUS_INK.sunHigh) : paint(BAUHAUS_INK.brick)} />
      </g>
      <rect y={HORIZON} width="1600" height={1000 - HORIZON} fill={paint(BAUHAUS_INK.ground)} />
      <path d={`M0 ${HORIZON}H1600`} stroke={oklchOf(BAUHAUS_INK.line)} strokeWidth="4" />
      <rect x="120" y="872" width="440" height="12" fill={paint(BAUHAUS_INK.cream)} />
      <g fill={paint(BAUHAUS_INK.ochre)}>
        {[1000, 1060, 1120, 1180, 1240, 1300].map((cx) => (
          <circle key={cx} cx={cx} cy="900" r="10" />
        ))}
      </g>
      <rect x="760" y="940" width="300" height="12" fill={paint(BAUHAUS_INK.brick)} />
    </g>
  );
}
