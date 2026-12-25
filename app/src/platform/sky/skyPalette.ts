/** The phases of a drawn sky through the day. */
export type SkyPhase = 'night' | 'dawn' | 'day' | 'dusk';

/**
 * Each phase's sky, top to bottom, from the brand's soft palette roles: pale by day in light mode, deep in dark mode.
 * The same tokens as the weather card's sky (`cards/weather/WeatherSky.tsx`), so every drawn sky on the board agrees.
 */
export const SKY_PHASE_GRADIENT: Record<SkyPhase, string> = {
  night: 'from-palette-indigo-soft via-palette-indigo-soft to-palette-violet-soft',
  dawn: 'from-palette-violet-soft via-palette-rose-soft to-palette-orange-soft',
  day: 'from-palette-sky-soft via-palette-sky-soft/70 to-palette-sky-soft/35',
  dusk: 'from-palette-indigo-soft via-palette-rose-soft to-palette-orange-soft',
};

/** The warm wash of a low afternoon sun, laid over the day sky from the bottom up. */
export const SKY_AFTERNOON_WASH = 'from-transparent via-palette-yellow-soft/40 to-palette-orange-soft/70';
