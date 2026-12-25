const PREFIX = 'card.weather.condition.';

/** What the card's sky draws for a condition (`WeatherSky.tsx`): clouds, fog, rain, snow or a storm. */
export type SkyWeather = 'clear' | 'few' | 'partly' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

/** The word key, the sky and the Lucide icon (by day, by night) of one weather condition. */
interface Condition {
  word: string;
  sky: SkyWeather;
  day: string;
  night: string;
}

const make = (word: string, sky: SkyWeather, day: string, night = day): Condition => ({ word: `${PREFIX}${word}`, sky, day, night });

const DRIZZLE = make('drizzle', 'drizzle', 'cloud-drizzle');
const FOG = make('fog', 'fog', 'cloud-fog');
const SHOWERS = make('showers', 'rain', 'cloud-rain');
const THUNDER_HAIL = make('thunderstorm-hail', 'storm', 'cloud-lightning');

/** WMO weather codes (the ones Open-Meteo sends) to their condition. */
const CONDITIONS: Readonly<Record<number, Condition>> = {
  0: make('clear', 'clear', 'sun', 'moon'),
  1: make('mostly-clear', 'few', 'sun', 'moon'),
  2: make('partly-cloudy', 'partly', 'cloud-sun', 'cloud-moon'),
  3: make('overcast', 'overcast', 'cloud'),
  45: FOG,
  48: FOG,
  51: DRIZZLE,
  53: DRIZZLE,
  55: DRIZZLE,
  56: make('freezing-drizzle', 'drizzle', 'cloud-drizzle'),
  57: make('freezing-drizzle', 'drizzle', 'cloud-drizzle'),
  61: make('light-rain', 'rain', 'cloud-rain'),
  63: make('rain', 'rain', 'cloud-rain'),
  65: make('heavy-rain', 'rain', 'cloud-rain'),
  66: make('freezing-rain', 'rain', 'cloud-rain'),
  67: make('freezing-rain', 'rain', 'cloud-rain'),
  71: make('light-snow', 'snow', 'cloud-snow'),
  73: make('snow', 'snow', 'cloud-snow'),
  75: make('heavy-snow', 'snow', 'cloud-snow'),
  77: make('snow-grains', 'snow', 'snowflake'),
  80: SHOWERS,
  81: SHOWERS,
  82: make('heavy-showers', 'rain', 'cloud-rain'),
  85: make('snow-showers', 'snow', 'cloud-snow'),
  86: make('snow-showers', 'snow', 'cloud-snow'),
  95: make('thunderstorm', 'storm', 'cloud-lightning'),
  96: THUNDER_HAIL,
  99: THUNDER_HAIL,
};

const UNKNOWN = make('unknown', 'overcast', 'cloud');

/** The word key, icon name and sky for a weather code; a code not in the table reads as unknown. */
export function conditionOf(code: number, isDay: boolean): { word: string; icon: string; sky: SkyWeather } {
  const condition = CONDITIONS[code] ?? UNKNOWN;
  return { word: condition.word, icon: isDay ? condition.day : condition.night, sky: condition.sky };
}
