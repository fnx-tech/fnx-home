import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { weatherMenu } from './menu';

/** The weather card has no options of its own; its options sheet holds the shared place choice. */
const WEATHER_OPTIONS_DEFAULTS: Record<string, never> = {};

export const card = defineCard({
  id: 'weather',
  nameKey: 'card.weather.name',
  sizes: [
    { w: 3, h: 2 },
    { w: 4, h: 2 },
    { w: 4, h: 4 },
    // The fourth size, allowed by the owner on 2026-10-22 (FT-C3 e): it shows more, not the 4×4 bigger.
    { w: 4, h: 6 },
  ],
  maxSizes: 4,
  startSize: { w: 3, h: 2 },
  options: {
    version: 1,
    defaults: WEATHER_OPTIONS_DEFAULTS,
    Part: lazyPart(() => import('./WeatherOptionsPart').then((m) => m.WeatherOptionsPart)),
  },
  // The card draws its own window onto the sky, so Default is no frame; Solid puts the sky in a Fenix Card.
  face: 'none',
  outside: [
    {
      address: 'https://api.open-meteo.com/v1/forecast',
      reason:
        'The forecast for the visitor’s place: now (temperature, feels-like, humidity, wind and gusts, UV, precipitation, dew point, pressure, visibility), the next 24 hours with their chance of rain and UV, and the next seven days with sunrise and sunset. Free, no key.',
      when: 'When the card opens without a fresh saved answer, 30 minutes after the last try, and when the place changes.',
    },
  ],
  menu: weatherMenu,
  render: lazyRender(async () => {
    const [{ WeatherCard }, { openMeteoClient }] = await Promise.all([
      import('./WeatherCard'),
      import('../../platform/weather/openMeteoClient'),
    ]);
    return ({ box }) => <WeatherCard box={box} client={openMeteoClient} />;
  }),
});
