import { AURORA_INK, type Lch, mixLch, oklchOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import { arcPoint, moonLitPath, starField } from './sceneParts';
import type { SceneProps } from './sceneProps';

const ARC = { left: 240, right: 1360, base: 840, rise: 560 };
const STARS = starField(50, 13, 20, 560);

/**
 * The veils of light, high to low: an ellipse [cx, cy, rx, ry, tilt in degrees], its colour at night and by day, and its
 * sway (units, seconds). Each fades from its middle to nothing at its edge, so the light has no outline anywhere.
 */
const VEILS: readonly { shape: readonly [number, number, number, number, number]; night: Lch; day: Lch; sway: number; seconds: number }[] =
  [
    { shape: [420, 170, 640, 80, 4], night: AURORA_INK.violet, day: AURORA_INK.lilac, sway: 90, seconds: 70 },
    { shape: [1120, 230, 720, 95, 5], night: AURORA_INK.teal, day: AURORA_INK.mint, sway: -80, seconds: 85 },
    { shape: [640, 320, 860, 125, -7], night: AURORA_INK.green, day: AURORA_INK.peach, sway: -110, seconds: 55 },
    { shape: [1200, 450, 700, 105, -4], night: AURORA_INK.green, day: AURORA_INK.mint, sway: 70, seconds: 95 },
  ];

/**
 * The aurora: wide soft veils of light over low snowy hills, the whole picture one slow gradient. At night the veils are
 * the green, teal and violet of the northern lights and sway and breathe; by day they fade to pale washes of peach, mint
 * and lilac in a light sky, and their hues turn a little with the hour. The sun is a soft glow, the moon a small disc.
 */
export function AuroraScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, progress, height, darkness, moonPhase, colours, hour } = state;
  const [x, y] = arcPoint(progress, height, ARC);
  const turn = 24 * Math.sin((2 * Math.PI * hour) / 24);
  const veilOf = (night: Lch, day: Lch): Lch => {
    const [l, c, h] = mixLch(day, night, darkness);
    return [l, c, (h + turn + 360) % 360];
  };
  const hill = mixLch(AURORA_INK.snow, AURORA_INK.hill, darkness);
  return (
    <g>
      <defs>
        {VEILS.map((veil, i) => {
          const colour = oklchOf(veilOf(veil.night, veil.day));
          return (
            <radialGradient key={veil.shape.join()} id={idOf(`veil${i}`)}>
              <stop offset="0" stopColor={colour} stopOpacity="0.9" />
              <stop offset="0.45" stopColor={colour} stopOpacity="0.45" />
              <stop offset="1" stopColor={colour} stopOpacity="0" />
            </radialGradient>
          );
        })}
        <radialGradient id={idOf('sunGlow')}>
          <stop offset="0" stopColor={oklchOf(AURORA_INK.sunGlow)} stopOpacity="0.75" />
          <stop offset="1" stopColor={oklchOf(AURORA_INK.sunGlow)} stopOpacity="0" />
        </radialGradient>
      </defs>
      {darkness > 0.2 && (
        <g data-sky-part="stars" opacity={darkness} fill={oklchOf(AURORA_INK.star)}>
          {STARS.map(([sx, sy, r], i) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r={r}>
              {isAnimated && i % 7 === 0 && <SkyTwinkle seconds={5 + (i % 4)} delay={i / 7} low={0.25} />}
            </circle>
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="420" fill={`url(#${idOf('sunGlow')})`} />
          <circle r="44" fill={oklchOf(AURORA_INK.sun)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="30" fill={oklchOf(AURORA_INK.moon)} opacity="0.12" />
          <path d={moonLitPath(30, moonPhase)} fill={oklchOf(AURORA_INK.moon)} />
        </g>
      )}
      <g data-sky-part="aurora" opacity={0.35 + 0.55 * darkness}>
        {VEILS.map(({ shape: [cx, cy, rx, ry, tilt], sway, seconds }, i) => (
          <g key={`${cx}-${cy}`}>
            {isAnimated && <SkyDrift by={`${sway} 0`} seconds={seconds} isSwing />}
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${tilt} ${cx} ${cy})`} fill={`url(#${idOf(`veil${i}`)})`}>
              {isAnimated && <SkyTwinkle seconds={seconds / 3} delay={i * 4} low={0.55} />}
            </ellipse>
          </g>
        ))}
      </g>
      <path d="M0 850C200 812 380 796 560 822S900 876 1100 838 1400 784 1600 812V1000H0z" fill={oklchOf(mixLch(colours[2], hill, 0.55))} />
      <path d="M0 918C300 886 600 896 800 926S1300 958 1600 898V1000H0z" fill={oklchOf(mixLch(colours[2], hill, 0.85))} />
    </g>
  );
}
