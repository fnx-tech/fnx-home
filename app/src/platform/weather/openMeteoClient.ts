import { parseForecast } from './parseForecast';
import type { Place, WeatherClient } from './types';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
/** Today and the seven days after it: the 4×6 size lists the week ahead. */
const FORECAST_DAYS = 8;

export interface OpenMeteoClientOptions {
  /** Defaults to the browser's `fetch`; tests pass a fake. */
  fetcher?: typeof fetch;
  /** Defaults to the browser's geolocation; tests pass a fake. */
  geolocation?: Pick<Geolocation, 'getCurrentPosition'>;
}

/** The weather client over Open-Meteo (free, no key) and the browser's geolocation. */
export function createOpenMeteoClient({ fetcher, geolocation }: OpenMeteoClientOptions = {}): WeatherClient {
  return {
    async forecast({ latitude, longitude }: Place, signal?: AbortSignal) {
      const query = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        current:
          'temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,uv_index,precipitation,wind_gusts_10m,dew_point_2m,pressure_msl,visibility',
        hourly: 'temperature_2m,weather_code,is_day,precipitation_probability,uv_index',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset',
        timezone: 'auto',
        forecast_days: String(FORECAST_DAYS),
      });
      const response = await (fetcher ?? fetch)(`${ENDPOINT}?${query}`, { signal });
      if (!response.ok) throw new Error(`The weather service answered ${response.status}.`);
      return parseForecast(await response.json());
    },
    locate() {
      const source = geolocation ?? (typeof navigator === 'undefined' ? undefined : navigator.geolocation);
      return new Promise<Place>((resolve, reject) => {
        if (!source) {
          reject(new Error('This device has no location service.'));
          return;
        }
        source.getCurrentPosition(
          ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
          (failure) => reject(new Error(failure.message)),
          { maximumAge: 600_000, timeout: 15_000 },
        );
      });
    },
  };
}

/** The app's client. */
export const openMeteoClient: WeatherClient = createOpenMeteoClient();
