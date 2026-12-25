import { type Lch, mixLch, oklchOf, shadeOf, UKIYO_INK } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import { arcPoint, moonLitPath, starField } from './sceneParts';
import type { SceneProps } from './sceneProps';

const ARC = { left: 220, right: 1380, base: 780, rise: 560 };
const STARS = starField(26, 7, 30, 520);

const PEAK = 'M520 820C740 710 930 530 1018 372L1040 360 1060 368 1080 358 1102 374C1190 530 1380 710 1600 800V820z';
const SNOW =
  'M1018 372L1040 360 1060 368 1080 358 1102 374C1120 404 1138 432 1158 462L1138 452 1126 478 1106 456 1090 490 1072 460 1054 488 1038 456 1020 478 1002 450 982 466C996 438 1008 400 1018 372z';

/** The ranges in front of the peak, far to near; each fades from its ridge down into the mist (bokashi). */
const RANGES: readonly { d: string; ink: number }[] = [
  {
    d: 'M0 760C120 730 220 700 330 716S520 760 640 742 820 690 960 724 1180 770 1300 748 1480 712 1600 730V1000H0z',
    ink: 0.45,
  },
  {
    d: 'M0 830C140 800 260 790 380 812S600 860 760 836 980 800 1120 824 1360 870 1480 846 1560 830 1600 834V1000H0z',
    ink: 0.68,
  },
  {
    d: 'M0 900C100 868 200 852 300 866S440 900 560 902 820 880 980 900 1260 940 1420 920 1560 900 1600 904V1000H0z',
    ink: 0.9,
  },
];

/**
 * Long bands of mist across the print: [x, y, width, height, seconds for one sway, sway in units, the range it lies in
 * front of (-1 the peak)].
 */
const MIST: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [1180, 600, 440, 18, 110, 50, -1],
  [1270, 626, 280, 12, 110, 50, -1],
  [240, 700, 600, 20, 70, 60, 0],
  [350, 726, 360, 13, 70, 60, 0],
  [880, 780, 620, 18, 90, -70, 1],
  [1010, 804, 380, 12, 90, -70, 1],
  [-40, 876, 520, 16, 80, 40, 2],
];

/** A pine on the near ridge: a leaning trunk, its branches, and flat pads of needles as on a print. */
const PINE_TRUNK = 'M244 906C240 862 232 822 250 782C262 756 284 738 304 718L310 724C292 744 272 766 262 788C250 820 256 862 258 906z';
const PINE_BRANCHES = 'M252 790C236 784 218 780 202 782M262 770C280 766 300 762 318 766M286 740C300 730 318 722 336 722';
const PINE_PADS: readonly (readonly [number, number, number, number])[] = [
  [312, 712, 48, 11],
  [342, 718, 30, 8],
  [198, 776, 38, 9],
  [322, 760, 34, 8],
  [276, 734, 26, 7],
];

/** The bands of mist lying in front of one layer of the print. */
function Mists({ layer, fill, opacity, isAnimated }: { layer: number; fill: string; opacity: number; isAnimated: boolean }) {
  return (
    <g fill={fill} opacity={opacity}>
      {MIST.filter((band) => band[6] === layer).map(([x, y, width, height, seconds, sway]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx={height / 2}>
          {isAnimated && <SkyDrift by={`${sway} 0`} seconds={seconds} isSwing />}
        </rect>
      ))}
    </g>
  );
}

/**
 * The mountain print: a snow-capped peak and ranges in front of it in Prussian blue, each fading into the mist below its
 * ridge as on a woodblock print, bands of mist that sway slowly, and a flat vermilion sun. At night the inks deepen,
 * a pale moon in its real phase hangs in a thin ring and a few stars come out.
 */
export function UkiyoScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, progress, height, darkness, moonPhase, colours } = state;
  const [x, y] = arcPoint(progress, height, ARC);
  const paper = colours[2];
  const ink = (colour: Lch, share: number) => oklchOf(mixLch(paper, shadeOf(colour, darkness * 0.55), share));
  const mist = oklchOf(mixLch(paper, UKIYO_INK.mist, 0.6));
  const mistOpacity = 0.6 - darkness * 0.3;
  const pine = oklchOf(shadeOf(UKIYO_INK.pine, darkness * 0.5));
  return (
    <g>
      <defs>
        <linearGradient id={idOf('peak')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={ink(UKIYO_INK.peak, 0.95)} />
          <stop offset="0.75" stopColor={ink(UKIYO_INK.peak, 0.45)} />
        </linearGradient>
        {RANGES.map((range, i) => (
          <linearGradient key={range.d} id={idOf(`range${i}`)} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={ink(UKIYO_INK.ridge, range.ink)} />
            <stop offset="0.7" stopColor={ink(UKIYO_INK.ridge, range.ink * 0.55)} />
          </linearGradient>
        ))}
      </defs>
      {darkness > 0.3 && (
        <g data-sky-part="stars" opacity={darkness * 0.9} fill={oklchOf(UKIYO_INK.star)}>
          {STARS.map(([sx, sy, r], i) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r={r}>
              {isAnimated && i % 5 === 0 && <SkyTwinkle seconds={5 + i / 3} delay={i / 4} low={0.3} />}
            </circle>
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="72" fill={oklchOf(UKIYO_INK.sun)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="66" fill="none" stroke={oklchOf(UKIYO_INK.moon)} strokeWidth="2" opacity="0.35" />
          <circle r="44" fill={oklchOf(UKIYO_INK.moon)} opacity="0.14" />
          <path d={moonLitPath(44, moonPhase)} fill={oklchOf(UKIYO_INK.moon)} />
        </g>
      )}
      {isDay && (
        <g data-sky-part="birds" fill="none" stroke={oklchOf(UKIYO_INK.bird)} strokeWidth="2.5" strokeLinecap="round">
          {isAnimated && <SkyDrift by="1500 -60" seconds={90} />}
          <path d="M80 300q10-9 20 0q10-9 20 0" />
          <path d="M130 272q8-7 16 0q8-7 16 0" />
          <path d="M40 262q7-6 14 0q7-6 14 0" />
        </g>
      )}
      <path d={PEAK} fill={`url(#${idOf('peak')})`} />
      <path d={SNOW} fill={oklchOf(shadeOf(UKIYO_INK.snow, darkness * 0.45))} />
      <Mists layer={-1} fill={mist} opacity={mistOpacity} isAnimated={isAnimated} />
      {RANGES.map((range, i) => (
        <g key={range.d}>
          <path d={range.d} fill={`url(#${idOf(`range${i}`)})`} />
          <Mists layer={i} fill={mist} opacity={mistOpacity} isAnimated={isAnimated} />
        </g>
      ))}
      <g data-sky-part="pine" fill={pine}>
        <path d={PINE_TRUNK} />
        <path d={PINE_BRANCHES} fill="none" stroke={pine} strokeWidth="5" strokeLinecap="round" />
        {PINE_PADS.map(([cx, cy, rx, ry]) => (
          <ellipse key={`${cx}-${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} />
        ))}
      </g>
    </g>
  );
}
