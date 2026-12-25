import { DUNE_INK, type Lch, mixLch, oklchOf } from '../skyColours';
import { SkyDrift } from './SkyDrift';
import { SkyTwinkle } from './SkyTwinkle';
import { arcPoint, moonLitPath, starField } from './sceneParts';
import type { SceneProps } from './sceneProps';

const ARC = { left: 260, right: 1340, base: 800, rise: 520 };
const STARS = starField(70, 11, 20, 640);
const MOON_RADIUS = 110;

/** The dunes far to near: the body, its shaded lee faces, its sand and how much of the sky's haze it takes. */
const DUNES: readonly { body: string; lee: readonly string[]; sand: Lch; haze: number }[] = [
  {
    body: 'M0 770C180 740 300 712 420 706C520 720 600 748 700 752C860 744 980 700 1100 690C1220 700 1320 740 1440 748C1520 744 1570 736 1600 734V1000H0z',
    lee: ['M420 706C520 720 600 748 700 752C600 772 500 764 420 706z', 'M1100 690C1220 700 1320 740 1440 748C1320 764 1200 748 1100 690z'],
    sand: DUNE_INK.sandFar,
    haze: 0.5,
  },
  {
    body: 'M0 840C160 820 260 800 360 790C460 800 560 830 680 842C820 836 900 806 1000 780C1100 790 1240 836 1380 846C1480 842 1560 832 1600 828V1000H0z',
    lee: ['M360 790C460 800 560 830 680 842C560 856 440 842 360 790z', 'M1000 780C1100 790 1240 836 1380 846C1240 862 1100 838 1000 780z'],
    sand: DUNE_INK.sandMid,
    haze: 0.25,
  },
  {
    body: 'M0 880C120 870 220 860 300 866C420 880 520 900 600 902C720 896 820 862 920 846C1040 856 1160 886 1260 896C1380 892 1480 868 1600 856V1000H0z',
    lee: ['M920 846C1040 856 1160 886 1260 896C1140 914 1020 892 920 846z'],
    sand: DUNE_INK.sandMid,
    haze: 0.08,
  },
  {
    body: 'M0 940C160 920 300 900 420 896C560 906 700 940 820 952C980 948 1120 920 1260 910C1380 916 1500 940 1600 948V1000H0z',
    lee: [
      'M420 896C560 906 700 940 820 952C680 968 540 946 420 896z',
      'M1260 910C1380 916 1500 940 1600 948V966C1480 968 1360 950 1260 910z',
    ],
    sand: DUNE_INK.sandNear,
    haze: 0,
  },
];

/** Wind ripples on the nearest dune. */
const RIPPLES = 'M140 962c60-10 120-12 180-6M220 980c70-10 140-10 210-2M980 968c60-12 130-16 190-10M1080 986c70-10 140-10 200-4';

/** The caravan on the far ridge, each camel at its foot point. */
const CARAVAN: readonly (readonly [number, number])[] = [
  [764, 752],
  [800, 750],
  [836, 748],
  [872, 745],
];

function Camel({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(0.8)`}>
      <ellipse cy="-17" rx="12" ry="6" />
      <ellipse cx="-2" cy="-22" rx="6" ry="5" />
      <path d="M9 -19C14 -22 15 -28 17 -32L20 -31C18 -26 16 -20 12 -15z" />
      <ellipse cx="21" cy="-32" rx="4" ry="2.2" />
      <path d="M-9 -13V0M-5 -13V0M6 -13V0M10 -13V0" strokeWidth="2" stroke="currentColor" />
    </g>
  );
}

/**
 * The dunes: smooth ridges of sand with shaded lee faces, hazier the farther they are, a small caravan on the far ridge,
 * a wide sun by day and by night a big moon in its real phase over a sky full of stars. Moonlight turns the sand cool.
 */
export function DunesScene({ state, idOf, isAnimated }: SceneProps) {
  const { isDay, progress, height, darkness, moonPhase, colours } = state;
  const [x, y] = arcPoint(progress, height, ARC);
  const sandOf = (sand: Lch, haze: number) => mixLch(mixLch(sand, DUNE_INK.night, darkness * 0.85), colours[2], haze);
  const caravan = oklchOf(mixLch(DUNE_INK.caravan, colours[2], 0.35));
  return (
    <g>
      <defs>
        <radialGradient id={idOf('sunGlow')}>
          <stop offset="0" stopColor={oklchOf(DUNE_INK.sunGlow)} stopOpacity="0.8" />
          <stop offset="1" stopColor={oklchOf(DUNE_INK.sunGlow)} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={idOf('moonGlow')}>
          <stop offset="0.35" stopColor={oklchOf(DUNE_INK.moonGlow)} stopOpacity="0.35" />
          <stop offset="1" stopColor={oklchOf(DUNE_INK.moonGlow)} stopOpacity="0" />
        </radialGradient>
      </defs>
      {darkness > 0.2 && (
        <g data-sky-part="stars" opacity={darkness} fill={oklchOf(DUNE_INK.star)}>
          {STARS.map(([sx, sy, r], i) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r={r}>
              {isAnimated && i % 8 === 0 && <SkyTwinkle seconds={4 + (i % 5)} delay={i / 8} low={0.2} />}
            </circle>
          ))}
        </g>
      )}
      {isDay ? (
        <g data-sky-part="sun" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="300" fill={`url(#${idOf('sunGlow')})`} opacity={0.4 + 0.4 * (1 - height)} />
          <circle r="64" fill={oklchOf(DUNE_INK.sun)} />
        </g>
      ) : (
        <g data-sky-part="moon" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r={MOON_RADIUS * 3} fill={`url(#${idOf('moonGlow')})`}>
            {isAnimated && <SkyTwinkle seconds={14} low={0.7} />}
          </circle>
          <circle r={MOON_RADIUS} fill={oklchOf(DUNE_INK.moonDark)} opacity="0.5" />
          <path d={moonLitPath(MOON_RADIUS, moonPhase)} fill={oklchOf(DUNE_INK.moon)} />
        </g>
      )}
      {isDay && (
        <g fill="none" stroke={oklchOf(DUNE_INK.moon)} strokeWidth="6" strokeLinecap="round" opacity="0.45">
          {isAnimated && <SkyDrift by="160 0" seconds={120} isSwing />}
          <path d="M180 240h260M260 264h140" />
          <path d="M1080 170h220M1140 194h120" />
        </g>
      )}
      {DUNES.map((dune, i) => (
        <g key={dune.body}>
          <path d={dune.body} fill={oklchOf(sandOf(dune.sand, dune.haze))} />
          <g fill={oklchOf(sandOf(DUNE_INK.shade, dune.haze))} opacity="0.4">
            {dune.lee.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          {i === 0 && (
            <g data-sky-part="caravan" fill={caravan} color={caravan}>
              {CARAVAN.map(([cx, cy]) => (
                <Camel key={cx} x={cx} y={cy} />
              ))}
            </g>
          )}
        </g>
      ))}
      <path d={RIPPLES} fill="none" stroke={oklchOf(sandOf(DUNE_INK.shade, 0))} strokeWidth="2" strokeLinecap="round" opacity="0.3" />
    </g>
  );
}
