import type { BrandRole } from './brandIds';

type Rgb = readonly [number, number, number];

/** Fenix's own dark text, used on light colours (the `--accent-foreground` of the Fenix brand). */
const DARK_TEXT: Rgb = [28, 28, 28];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
/** The page behind text in the Fenix brand, light and dark. */
const LIGHT_PAGE: Rgb = [247, 247, 247];
const DARK_PAGE: Rgb = [28, 28, 28];
/** Enough contrast for body text. */
const READABLE = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColour(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

export function hexToRgb(hex: string): Rgb {
  const int = Number.parseInt(hex.slice(1), 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

/** The form the Fenix tokens take: three space-separated channels, `139 31 15`. */
export function triple([r, g, b]: Rgb): string {
  return `${r} ${g} ${b}`;
}

function luminance([r, g, b]: Rgb): number {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  // map() types its result as number[]; the three channels of an Rgb tuple stay three.
  return from.map((value, i) => Math.round(value + ((to[i] ?? 0) - value) * amount)) as unknown as Rgb;
}

/** Dark text or white, whichever reads better on the colour. */
export function foregroundFor(background: Rgb): Rgb {
  return contrast(background, WHITE) >= contrast(background, DARK_TEXT) ? WHITE : DARK_TEXT;
}

/** The colour moved toward black (light page) or white (dark page) until it reads as text on that page. */
function textOn(colour: Rgb, page: Rgb, toward: Rgb): Rgb {
  let result = colour;
  for (let step = 1; step <= 20 && contrast(result, page) < READABLE; step += 1) {
    result = mix(colour, toward, step * 0.05);
  }
  return result;
}

export interface BrandTokens {
  role: BrandRole;
  /** Applied in both modes: the colour, its text colour on it, and its states. */
  shared: Record<string, string>;
  /** `--<role>-text`, the colour for text on the page, in light mode. */
  lightText: string;
  /** The same in dark mode. */
  darkText: string;
}

/** Every token the Fenix brand sets for one role, worked out from the picked colour. */
export function tokensFor(role: BrandRole, hex: string): BrandTokens {
  const base = hexToRgb(hex);
  return {
    role,
    shared: {
      [role]: triple(base),
      [`${role}-foreground`]: triple(foregroundFor(base)),
      [`${role}-hover`]: triple(mix(base, WHITE, 0.15)),
      [`${role}-active`]: triple(mix(base, BLACK, 0.2)),
      [`${role}-disabled`]: triple(mix(base, WHITE, 0.55)),
    },
    lightText: triple(textOn(base, LIGHT_PAGE, BLACK)),
    darkText: triple(textOn(base, DARK_PAGE, WHITE)),
  };
}
