/**
 * Every colour the sky draws, in one file.
 *
 * Exemption to Fenix B1 (colours only from brand roles), approved by the owner and recorded as FT-L1: the sky is a
 * picture of the real sky by the hour, so its colours are its own and follow no brand. Colours are kept as OKLCH
 * numbers [lightness, chroma, hue] and turned into CSS by `oklchOf`; no other file in this folder holds a colour.
 */

export type Lch = readonly [number, number, number];

/** One stop of the sky by the hour: [hour on the reference day, top, middle, bottom]. */
export type SkyFrame = readonly [number, Lch, Lch, Lch];

/**
 * The reference day the frames are drawn for: Baghdad in mid-October, sunrise 6.1 and sunset 17.7. The real hour is
 * mapped onto this day by its place between the real sunrise and sunset (`skyState.ts`), so the colours follow the season.
 */
export const REFERENCE_SUNRISE = 6.1;
export const REFERENCE_SUNSET = 17.7;

const NIGHT: SkyFrame = [0, [0.17, 0.035, 270], [0.21, 0.04, 268], [0.26, 0.045, 265]];

/** The deeper sky of the garden and the Tigris. */
export const DEEP_FRAMES: readonly SkyFrame[] = [
  NIGHT,
  [4.8, [0.2, 0.045, 275], [0.3, 0.06, 290], [0.42, 0.08, 330]],
  [6.1, [0.48, 0.09, 260], [0.7, 0.1, 40], [0.83, 0.11, 70]],
  [8, [0.66, 0.12, 238], [0.79, 0.08, 225], [0.88, 0.05, 210]],
  [13, [0.64, 0.13, 240], [0.78, 0.09, 230], [0.9, 0.04, 215]],
  [16.6, [0.6, 0.12, 245], [0.76, 0.1, 60], [0.86, 0.11, 75]],
  [17.7, [0.42, 0.11, 290], [0.6, 0.16, 35], [0.72, 0.15, 55]],
  [18.8, [0.24, 0.07, 280], [0.32, 0.08, 300], [0.4, 0.09, 320]],
  [20, NIGHT[1], NIGHT[2], NIGHT[3]],
  [24, NIGHT[1], NIGHT[2], NIGHT[3]],
];

const PAPER_NIGHT: SkyFrame = [0, [0.2, 0.03, 265], [0.24, 0.035, 262], [0.29, 0.035, 258]];

/** The paler, paper-like sky of the astrolabe. */
export const PAPER_FRAMES: readonly SkyFrame[] = [
  PAPER_NIGHT,
  [4.8, [0.24, 0.04, 270], [0.34, 0.05, 300], [0.48, 0.06, 40]],
  [6.1, [0.58, 0.06, 245], [0.78, 0.06, 60], [0.9, 0.05, 80]],
  [8, [0.78, 0.06, 235], [0.88, 0.035, 220], [0.94, 0.025, 85]],
  [13, [0.8, 0.06, 235], [0.9, 0.03, 220], [0.95, 0.02, 85]],
  [16.6, [0.74, 0.06, 240], [0.86, 0.05, 70], [0.92, 0.05, 80]],
  [17.7, [0.46, 0.07, 285], [0.64, 0.1, 40], [0.78, 0.09, 60]],
  [18.8, [0.27, 0.05, 275], [0.34, 0.05, 295], [0.4, 0.05, 320]],
  [20, PAPER_NIGHT[1], PAPER_NIGHT[2], PAPER_NIGHT[3]],
  [24, PAPER_NIGHT[1], PAPER_NIGHT[2], PAPER_NIGHT[3]],
];

type Frame3 = readonly [Lch, Lch, Lch];

/** A whole frame list from seven moments: night, the blue before dawn, sunrise, day, afternoon, sunset and twilight. */
function framesOf(
  night: Frame3,
  blueHour: Frame3,
  sunrise: Frame3,
  day: Frame3,
  afternoon: Frame3,
  sunset: Frame3,
  twilight: Frame3,
): SkyFrame[] {
  return [
    [0, ...night],
    [4.8, ...blueHour],
    [6.1, ...sunrise],
    [8, ...day],
    [13, ...day],
    [16.6, ...afternoon],
    [17.7, ...sunset],
    [18.8, ...twilight],
    [20, ...night],
    [24, ...night],
  ];
}

/** Bauhaus: a flat paper sky by day, ink blue at night, terracotta at the turns. */
export const BAUHAUS_FRAMES: readonly SkyFrame[] = framesOf(
  [
    [0.24, 0.045, 262],
    [0.26, 0.045, 260],
    [0.29, 0.045, 258],
  ],
  [
    [0.3, 0.05, 265],
    [0.4, 0.05, 290],
    [0.55, 0.06, 40],
  ],
  [
    [0.72, 0.05, 240],
    [0.84, 0.06, 60],
    [0.9, 0.06, 75],
  ],
  [
    [0.9, 0.03, 90],
    [0.93, 0.025, 88],
    [0.95, 0.02, 85],
  ],
  [
    [0.88, 0.04, 80],
    [0.9, 0.05, 70],
    [0.92, 0.05, 70],
  ],
  [
    [0.6, 0.08, 40],
    [0.72, 0.1, 45],
    [0.82, 0.08, 65],
  ],
  [
    [0.32, 0.05, 270],
    [0.38, 0.06, 300],
    [0.45, 0.06, 330],
  ],
);

/** The mountain print: washi paper by day, Prussian blue at night, rose at dawn and vermilion at dusk. */
export const UKIYO_FRAMES: readonly SkyFrame[] = framesOf(
  [
    [0.22, 0.05, 255],
    [0.27, 0.05, 250],
    [0.33, 0.045, 245],
  ],
  [
    [0.28, 0.05, 260],
    [0.45, 0.05, 300],
    [0.66, 0.06, 20],
  ],
  [
    [0.7, 0.05, 240],
    [0.85, 0.06, 20],
    [0.92, 0.05, 60],
  ],
  [
    [0.8, 0.05, 225],
    [0.9, 0.03, 200],
    [0.95, 0.025, 85],
  ],
  [
    [0.78, 0.05, 225],
    [0.88, 0.04, 70],
    [0.93, 0.04, 75],
  ],
  [
    [0.5, 0.09, 290],
    [0.7, 0.13, 35],
    [0.84, 0.1, 60],
  ],
  [
    [0.28, 0.06, 265],
    [0.38, 0.06, 290],
    [0.5, 0.06, 330],
  ],
);

/** The desert: a deep clear night, a rose dawn, a hot pale noon, an orange dusk. */
export const DUNE_FRAMES: readonly SkyFrame[] = framesOf(
  [
    [0.15, 0.04, 275],
    [0.2, 0.05, 280],
    [0.27, 0.06, 295],
  ],
  [
    [0.2, 0.05, 280],
    [0.33, 0.07, 310],
    [0.5, 0.09, 350],
  ],
  [
    [0.52, 0.08, 255],
    [0.74, 0.1, 30],
    [0.86, 0.12, 65],
  ],
  [
    [0.68, 0.11, 238],
    [0.82, 0.06, 220],
    [0.91, 0.04, 85],
  ],
  [
    [0.66, 0.11, 240],
    [0.8, 0.07, 70],
    [0.88, 0.08, 75],
  ],
  [
    [0.4, 0.12, 300],
    [0.62, 0.17, 40],
    [0.78, 0.16, 60],
  ],
  [
    [0.22, 0.07, 285],
    [0.3, 0.08, 305],
    [0.4, 0.1, 330],
  ],
);

/** The city: a night sky that keeps a glow at the horizon from its own lights. */
export const CITY_FRAMES: readonly SkyFrame[] = framesOf(
  [
    [0.18, 0.04, 265],
    [0.25, 0.05, 285],
    [0.36, 0.06, 330],
  ],
  [
    [0.22, 0.05, 270],
    [0.34, 0.06, 300],
    [0.5, 0.08, 20],
  ],
  [
    [0.55, 0.08, 255],
    [0.75, 0.08, 45],
    [0.86, 0.08, 70],
  ],
  [
    [0.7, 0.1, 240],
    [0.83, 0.06, 225],
    [0.9, 0.03, 220],
  ],
  [
    [0.66, 0.1, 245],
    [0.8, 0.07, 60],
    [0.87, 0.08, 70],
  ],
  [
    [0.42, 0.1, 285],
    [0.6, 0.14, 30],
    [0.74, 0.13, 50],
  ],
  [
    [0.24, 0.06, 275],
    [0.33, 0.07, 300],
    [0.44, 0.08, 330],
  ],
);

/** The aurora: teal and ink at night, pastel washes by day. */
export const AURORA_FRAMES: readonly SkyFrame[] = framesOf(
  [
    [0.16, 0.04, 255],
    [0.2, 0.045, 225],
    [0.26, 0.05, 205],
  ],
  [
    [0.22, 0.05, 265],
    [0.36, 0.06, 300],
    [0.55, 0.07, 350],
  ],
  [
    [0.62, 0.07, 280],
    [0.8, 0.07, 340],
    [0.9, 0.07, 50],
  ],
  [
    [0.8, 0.06, 245],
    [0.88, 0.04, 290],
    [0.93, 0.035, 20],
  ],
  [
    [0.78, 0.06, 260],
    [0.86, 0.05, 330],
    [0.91, 0.05, 50],
  ],
  [
    [0.46, 0.09, 300],
    [0.66, 0.12, 350],
    [0.8, 0.1, 40],
  ],
  [
    [0.22, 0.06, 270],
    [0.3, 0.06, 250],
    [0.38, 0.06, 220],
  ],
);

/** The flat paints of the Bauhaus scene. */
export const BAUHAUS_INK = {
  sunLow: [0.6, 0.17, 35],
  sunHigh: [0.84, 0.15, 85],
  moon: [0.95, 0.025, 90],
  moonLine: [0.95, 0.025, 90],
  star: [0.95, 0.03, 90],
  cloud: [0.98, 0.012, 90],
  slate: [0.52, 0.08, 250],
  ochre: [0.77, 0.12, 80],
  brick: [0.58, 0.14, 35],
  cream: [0.93, 0.03, 85],
  charcoal: [0.3, 0.02, 260],
  ground: [0.38, 0.03, 255],
  line: [0.25, 0.02, 260],
} as const satisfies Record<string, Lch>;

/** The woodblock inks of the mountain print. */
export const UKIYO_INK = {
  sun: [0.62, 0.19, 32],
  moon: [0.94, 0.04, 90],
  star: [0.95, 0.03, 90],
  peak: [0.42, 0.1, 252],
  ridge: [0.32, 0.07, 250],
  snow: [0.97, 0.01, 240],
  mist: [0.97, 0.015, 85],
  pine: [0.26, 0.05, 200],
  bird: [0.3, 0.03, 250],
} as const satisfies Record<string, Lch>;

/** The sands, the moon and the caravan of the desert. */
export const DUNE_INK = {
  sun: [0.97, 0.07, 88],
  sunGlow: [0.92, 0.14, 75],
  moon: [0.95, 0.035, 85],
  moonDark: [0.4, 0.03, 270],
  moonGlow: [0.9, 0.05, 260],
  star: [0.97, 0.02, 85],
  sandFar: [0.84, 0.07, 75],
  sandMid: [0.76, 0.1, 65],
  sandNear: [0.66, 0.12, 50],
  shade: [0.5, 0.1, 35],
  night: [0.3, 0.06, 285],
  caravan: [0.3, 0.04, 40],
} as const satisfies Record<string, Lch>;

/** The towers, windows and lights of the city. */
export const CITY_INK = {
  sun: [0.96, 0.09, 85],
  sunGlow: [0.92, 0.13, 70],
  moon: [0.95, 0.03, 90],
  star: [0.96, 0.02, 85],
  far: [0.62, 0.05, 260],
  near: [0.36, 0.035, 262],
  street: [0.26, 0.03, 265],
  window: [0.88, 0.13, 80],
  glass: [0.92, 0.03, 230],
  beacon: [0.65, 0.22, 25],
  bird: [0.3, 0.03, 255],
} as const satisfies Record<string, Lch>;

/** The lights of the aurora: by night its curtains, by day pale washes; and the snowy hills under it. */
export const AURORA_INK = {
  sun: [0.98, 0.04, 85],
  sunGlow: [0.95, 0.08, 60],
  moon: [0.95, 0.03, 220],
  star: [0.97, 0.02, 200],
  green: [0.84, 0.18, 160],
  teal: [0.8, 0.13, 195],
  violet: [0.66, 0.16, 305],
  peach: [0.92, 0.07, 45],
  lilac: [0.88, 0.06, 300],
  mint: [0.92, 0.06, 170],
  hill: [0.3, 0.04, 240],
  snow: [0.9, 0.02, 230],
} as const satisfies Record<string, Lch>;

/** The fixed colours of the drawings: sun, moon, stars, land, trees, birds and owls. */
export const INK = {
  star: [0.97, 0.02, 85],
  sunHalo: [0.9, 0.12, 85],
  sunBody: [0.9, 0.15, 80],
  sunCore: [0.94, 0.13, 90],
  sunPale: [0.95, 0.1, 85],
  sunGlowCore: [0.97, 0.1, 85],
  sunGlowMid: [0.95, 0.13, 80],
  sunGlowEdge: [0.9, 0.15, 70],
  sunRiver: [0.97, 0.08, 88],
  halo: [0.98, 0.06, 85],
  moonHalo: [0.95, 0.03, 90],
  moonBody: [0.95, 0.04, 90],
  moonPale: [0.96, 0.03, 90],
  moonGlowEdge: [0.9, 0.04, 260],
  moonCrater: [0.88, 0.02, 90],
  moonPath: [0.92, 0.03, 260],
  sunPath: [0.95, 0.12, 82],
  cloud: [0.98, 0.01, 85],
  paperShadow: [0.25, 0.05, 60],
  hills: [0.74, 0.05, 260],
  meadow: [0.7, 0.07, 160],
  palm: [0.48, 0.06, 155],
  sand: [0.82, 0.08, 80],
  sandNear: [0.74, 0.09, 70],
  bark: [0.42, 0.05, 50],
  leafDark: [0.55, 0.1, 150],
  leafMid: [0.6, 0.11, 145],
  leafLight: [0.66, 0.11, 140],
  flock: [0.3, 0.04, 60],
  robin: [0.62, 0.15, 40],
  bluebird: [0.55, 0.12, 230],
  beak: [0.8, 0.15, 80],
  eyeDot: [0.2, 0.02, 60],
  owl: [0.55, 0.05, 60],
  owlBelly: [0.72, 0.05, 70],
  owlEye: [0.9, 0.14, 90],
  owlPupil: [0.15, 0.02, 60],
  owlBeak: [0.75, 0.12, 70],
  nightShade: [0.22, 0.07, 268],
  lineDark: [0.26, 0.03, 255],
  lineLight: [0.94, 0.02, 85],
  shimmer: [1, 0, 0],
} as const satisfies Record<string, Lch>;

/** The CSS colour for an OKLCH triple, with an optional alpha. */
export function oklchOf([l, c, h]: Lch, alpha?: number): string {
  const base = `${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)}`;
  return alpha === undefined ? `oklch(${base})` : `oklch(${base} / ${alpha})`;
}

/** The silhouette colour of the Tigris bank: a darker shade of the middle of the sky. */
export function silhouetteOf([l, c, h]: Lch): Lch {
  return [l * 0.32, c * 0.6, h];
}

/** A colour between `a` and `b`: 0 gives `a`, 1 gives `b`. The hue turns the short way round. */
export function mixLch(a: Lch, b: Lch, t: number): Lch {
  const turn = (((b[2] - a[2] + 540) % 360) - 180) * t;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] + turn + 360) % 360];
}

/** A land colour in less light: `darkness` 0 keeps it, 1 is its night shade, darker and bluer. */
export function shadeOf([l, c, h]: Lch, darkness: number): Lch {
  return mixLch([l, c, h], [l * 0.42, c * 0.7 + 0.015, 265], darkness);
}
