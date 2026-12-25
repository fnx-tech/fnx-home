import {
  AURORA_FRAMES,
  BAUHAUS_FRAMES,
  CITY_FRAMES,
  DEEP_FRAMES,
  DUNE_FRAMES,
  type Lch,
  PAPER_FRAMES,
  REFERENCE_SUNRISE,
  REFERENCE_SUNSET,
  type SkyFrame,
  UKIYO_FRAMES,
} from './skyColours';
import type { SkyId } from './skyIds';
import { moonPhaseAt, sunTimes, zoneClock } from './solar';

export type SkyPhase = 'night' | 'dawn' | 'day' | 'dusk';

export interface SkyState {
  /** Local hours since midnight. */
  hour: number;
  sunrise: number;
  sunset: number;
  /** True between sunrise and sunset: the sun is up, otherwise the moon. */
  isDay: boolean;
  /** How far along its arc the body is: 0 rising, 0.5 at the top, 1 setting. */
  progress: number;
  /** Height on the arc: 0 at the horizon, 1 at the top. */
  height: number;
  phase: SkyPhase;
  /** How dark the land is: 0 in full day, 1 in full night, easing through dawn and dusk (lit windows, night shades). */
  darkness: number;
  /** The moon's age as a share of the lunar month: 0 new, 0.5 full. */
  moonPhase: number;
  /** Sky colours top, middle and bottom. */
  colours: readonly [Lch, Lch, Lch];
}

const FRAMES: Record<SkyId, readonly SkyFrame[]> = {
  garden: DEEP_FRAMES,
  astrolabe: PAPER_FRAMES,
  tigris: DEEP_FRAMES,
  bauhaus: BAUHAUS_FRAMES,
  ukiyo: UKIYO_FRAMES,
  dunes: DUNE_FRAMES,
  city: CITY_FRAMES,
  aurora: AURORA_FRAMES,
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpHue = (a: number, b: number, t: number) => (a + (((b - a + 540) % 360) - 180) * t + 360) % 360;
const mix = (a: Lch, b: Lch, t: number): Lch => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerpHue(a[2], b[2], t)];

function coloursAt(hour: number, frames: readonly SkyFrame[]): readonly [Lch, Lch, Lch] {
  const next = Math.max(
    1,
    frames.findIndex((f) => f[0] > hour),
  );
  const a = frames[next - 1] ?? frames[0];
  const b = frames[next] ?? a;
  if (!a || !b) throw new Error('The sky needs at least one colour frame.');
  const t = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0] || 1)));
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
}

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** 1 at night, falling from an hour before sunrise to an hour after, rising from half an hour before sunset to 1.3 after. */
function darknessAt(hour: number, sunrise: number, sunset: number): number {
  const noon = (sunrise + sunset) / 2;
  return hour < noon ? 1 - smooth(sunrise - 1, sunrise + 1, hour) : smooth(sunset - 0.5, sunset + 1.3, hour);
}

/** Where the sky stands at `date` in `timeZone`: which body is up, where on its arc, the phase and the colours. */
export function skyStateAt(date: Date, timeZone: string, sky: SkyId): SkyState {
  const { hour } = zoneClock(date, timeZone);
  const { sunrise, sunset } = sunTimes(date, timeZone);
  const isDay = hour >= sunrise && hour <= sunset;
  const nightLength = 24 - sunset + sunrise;
  const progress = isDay ? (hour - sunrise) / (sunset - sunrise) : ((hour < sunrise ? hour + 24 : hour) - sunset) / nightLength;
  const phase: SkyPhase =
    hour < sunrise - 1 || hour >= sunset + 1.3 ? 'night' : hour < sunrise + 1.5 ? 'dawn' : hour < sunset - 1 ? 'day' : 'dusk';
  // The colour frames are drawn for one reference day; place the hour on it by its share of the real day or night.
  const referenceHour = isDay
    ? REFERENCE_SUNRISE + progress * (REFERENCE_SUNSET - REFERENCE_SUNRISE)
    : (REFERENCE_SUNSET + progress * (24 - REFERENCE_SUNSET + REFERENCE_SUNRISE)) % 24;
  return {
    hour,
    sunrise,
    sunset,
    isDay,
    progress,
    height: Math.sin(Math.PI * progress),
    phase,
    darkness: darknessAt(hour, sunrise, sunset),
    moonPhase: moonPhaseAt(date),
    colours: coloursAt(referenceHour, FRAMES[sky]),
  };
}
