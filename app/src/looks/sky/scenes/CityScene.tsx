import { CITY_INK, mixLch, oklchOf, shadeOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import { arcPoint, moonLitPath, seeded, starField } from './sceneParts';
import type { SceneProps } from './sceneProps';

const STREET = 900;
const ARC = { left: 200, right: 1400, base: 860, rise: 600 };
const STARS = starField(24, 5, 20, 420);

/** A tower: its box and, for the near row, its windows, each with the share of the night after which it is lit. */
interface Tower {
  x: number;
  width: number;
  top: number;
}
interface Window {
  x: number;
  y: number;
  lightsAt: number;
}

/** The mosque on the near row: its dome hall and minaret stand where no tower is drawn. */
const MOSQUE_FROM = 1150;
const MOSQUE_TO = 1360;

function towersOf(seed: number, minWidth: number, maxWidth: number, lowest: number, highest: number, gap: number): Tower[] {
  const next = seeded(seed);
  const towers: Tower[] = [];
  for (let x = -20 + next() * 20; x < 1600; ) {
    const width = Math.round(minWidth + next() * (maxWidth - minWidth));
    // Lower in the middle, where the cards sit.
    const middle = Math.abs(x + width / 2 - 800) < 300 ? 0.6 : 1;
    const top = Math.round(STREET - (lowest + next() * (highest - lowest)) * middle);
    towers.push({ x: Math.round(x), width, top });
    x += width + Math.round(next() * gap);
  }
  return towers;
}

const FAR = towersOf(3, 50, 110, 140, 320, 6);
const NEAR = towersOf(9, 70, 140, 90, 330, 34).filter((t) => t.x + t.width < MOSQUE_FROM || t.x > MOSQUE_TO);

function windowsOf(towers: readonly Tower[], seed: number, stepX: number, stepY: number, inset: number): Window[] {
  const next = seeded(seed);
  return towers.flatMap(({ x, width, top }) => {
    const found: Window[] = [];
    for (let wx = x + inset; wx + stepX / 2 < x + width - inset; wx += stepX) {
      for (let wy = top + inset + 4; wy < STREET - inset - 6; wy += stepY) found.push({ x: wx, y: wy, lightsAt: next() });
    }
    return found;
  });
}

const NEAR_WINDOWS = windowsOf(NEAR, 21, 16, 22, 10);
const FAR_WINDOWS = windowsOf(FAR, 33, 12, 16, 8);
/** A few windows that are dark all evening and switch on and off now and then at night. */
const RESTLESS = NEAR_WINDOWS.filter((w) => w.lightsAt > 0.9)
  .filter((_, i) => i % 3 === 0)
  .slice(0, 10);

const boxes = (towers: readonly Tower[]) => towers.map(({ x, width, top }) => `M${x} ${STREET}V${top}h${width}V${STREET}z`).join('');
const FAR_PATH = boxes(FAR);
const NEAR_PATH = boxes(NEAR);
const windowPath = (windows: readonly Window[], w: number, h: number) => windows.map(({ x, y }) => `M${x} ${y}h${w}v${h}h-${w}z`).join('');
const ALL_NEAR_WINDOWS = windowPath(NEAR_WINDOWS, 7, 10);

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How late in the night it is: 0 in the evening, rising from ten to one, when most windows have gone dark, back to 0 by six. */
const latenessAt = (hour: number) => (hour < 12 ? Math.min(smooth(22, 25, hour + 24), 1 - smooth(4.5, 6, hour)) : smooth(22, 25, hour));

/**
 * The city: two rows of towers, the far one hazy, with a mosque's dome and minaret among the near ones and a mast with
 * a red beacon. As the light goes the windows come on one by one, most of them by late evening, and many go dark again
 * after midnight; a few switch on and off in the night. By day the glass only catches the sky.
 */
export function CityScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, progress, height, darkness, moonPhase, colours, hour } = state;
  const [x, y] = arcPoint(progress, height, ARC);
  const lit = darkness * (0.8 - 0.45 * latenessAt(hour));
  const nearLit = windowPath(
    NEAR_WINDOWS.filter((w) => w.lightsAt < lit),
    7,
    10,
  );
  const farLit = windowPath(
    FAR_WINDOWS.filter((w) => w.lightsAt < lit * 0.8),
    4,
    6,
  );
  const near = oklchOf(shadeOf(CITY_INK.near, darkness * 0.7));
  const far = oklchOf(mixLch(shadeOf(CITY_INK.far, darkness * 0.6), colours[2], 0.4));
  const windowColour = oklchOf(CITY_INK.window);
  return (
    <g>
      <defs>
        <radialGradient id={idOf('sunGlow')}>
          <stop offset="0" stopColor={oklchOf(CITY_INK.sunGlow)} stopOpacity="0.7" />
          <stop offset="1" stopColor={oklchOf(CITY_INK.sunGlow)} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={idOf('cityGlow')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={windowColour} stopOpacity="0" />
          <stop offset="1" stopColor={windowColour} stopOpacity="0.22" />
        </linearGradient>
      </defs>
      {darkness > 0.4 && (
        <g data-sky-part="stars" opacity={darkness * 0.7} fill={oklchOf(CITY_INK.star)}>
          {STARS.map(([sx, sy, r], i) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r={r}>
              {isAnimated && i % 6 === 0 && <SkyTwinkle seconds={5 + i / 4} delay={i / 6} low={0.3} />}
            </circle>
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="260" fill={`url(#${idOf('sunGlow')})`} opacity={0.35 + 0.45 * (1 - height)} />
          <circle r="56" fill={oklchOf(CITY_INK.sun)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="38" fill={oklchOf(CITY_INK.moon)} opacity="0.12" />
          <path d={moonLitPath(38, moonPhase)} fill={oklchOf(CITY_INK.moon)} />
        </g>
      )}
      {isDay && (
        <g data-sky-part="birds" fill={oklchOf(CITY_INK.bird)}>
          {isAnimated && <SkyDrift by="1700 30" seconds={70} />}
          <path d="M0 330q10-8 20 0q10-8 20 0q-10-4-20 2q-10-6-20-2z" />
          <path d="M54 304q8-7 16 0q8-7 16 0q-8-3-16 1q-8-4-16-1z" />
          <path d="M-36 300q7-6 14 0q7-6 14 0q-7-3-14 1q-7-4-14-1z" />
        </g>
      )}
      {darkness > 0.2 && <rect y="560" width="1600" height={STREET - 560} fill={`url(#${idOf('cityGlow')})`} opacity={darkness} />}
      <path d={FAR_PATH} fill={far} />
      {farLit && <path d={farLit} fill={windowColour} opacity="0.55" />}
      <g fill={near}>
        <path d={NEAR_PATH} />
        <rect x="1180" y="790" width="130" height={STREET - 790} />
        <path d="M1195 792a50 48 0 0 1 100 0z" />
        <path d="M1244 744v-14" stroke={near} strokeWidth="3" />
        <rect x="1328" y="500" width="18" height={STREET - 500} />
        <rect x="1320" y="572" width="34" height="10" rx="2" />
        <path d="M1326 500l11-48 11 48z" />
        <path d="M300 760V560" stroke={near} strokeWidth="4" />
        <path d="M284 760l16-90 16 90z" />
      </g>
      <path d={ALL_NEAR_WINDOWS} fill={oklchOf(CITY_INK.glass)} opacity={0.2 * (1 - darkness)} />
      {nearLit && <path data-sky-part="windows" d={nearLit} fill={windowColour} />}
      {darkness > 0.6 && (
        <g fill={windowColour}>
          {RESTLESS.map((w, i) => (
            <rect key={`${w.x}-${w.y}`} x={w.x} y={w.y} width="7" height="10" opacity={isAnimated ? 0 : 1}>
              {isAnimated && (
                <animate attributeName="opacity" values="0;0;1;1;0" dur={`${23 + i * 7}s`} begin={`${i * 3}s`} repeatCount="indefinite" />
              )}
            </rect>
          ))}
          <circle data-sky-part="beacon" cx="300" cy="556" r="5" fill={oklchOf(CITY_INK.beacon)}>
            {isAnimated && <SkyTwinkle seconds={3} low={0.15} />}
          </circle>
        </g>
      )}
      <rect y={STREET} width="1600" height={1000 - STREET} fill={oklchOf(shadeOf(CITY_INK.street, darkness * 0.6))} />
      {darkness > 0.4 && <path d="M0 930H1600" stroke={windowColour} strokeWidth="2" strokeDasharray="3 37" opacity={0.5 * darkness} />}
    </g>
  );
}
