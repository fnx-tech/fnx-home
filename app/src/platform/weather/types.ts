/** A place on earth, in degrees. */
export interface Place {
  latitude: number;
  longitude: number;
}

/**
 * The weather now. `code` is the WMO weather code; `time` is local to the place, "YYYY-MM-DDTHH:MM".
 * Temperatures in °C, wind and gusts in km/h with the direction it blows from in degrees, precipitation in mm over the
 * last quarter hour, pressure at sea level in hPa, visibility in metres. A value the service left out is undefined.
 */
export interface CurrentWeather {
  time: string;
  temperature: number;
  code: number;
  isDay: boolean;
  feelsLike: number | undefined;
  humidity: number | undefined;
  windSpeed: number | undefined;
  windDirection: number | undefined;
  uvIndex: number | undefined;
  precipitation: number | undefined;
  windGusts: number | undefined;
  dewPoint: number | undefined;
  pressure: number | undefined;
  visibility: number | undefined;
}

/** One hour of the forecast; `time` is local to the place, "YYYY-MM-DDTHH:00"; `rainChance` in percent. */
export interface HourForecast {
  time: string;
  temperature: number;
  code: number;
  isDay: boolean;
  rainChance: number | undefined;
}

/**
 * One day of the forecast; `date` is "YYYY-MM-DD" in the place's own calendar day; sunrise, sunset and `uvPeak` (the
 * hour of the day's highest UV index) are local ISO times.
 */
export interface DayForecast {
  date: string;
  high: number;
  low: number;
  code: number;
  rainChance: number | undefined;
  uvMax: number | undefined;
  uvPeak: string | undefined;
  sunrise: string | undefined;
  sunset: string | undefined;
}

/** Raw values only (UI-W1): codes, numbers and ISO times. Words for them belong to whoever shows them. */
export interface Forecast {
  /** The place's IANA time zone, when the answer named a usable one. */
  timeZone: string | undefined;
  current: CurrentWeather;
  /** The hours after `current.time`, soonest first. */
  hours: HourForecast[];
  /** Today first, then the following days. */
  days: DayForecast[];
}

/** The weather data client: the only way the app reaches a weather service or the device's location. */
export interface WeatherClient {
  /** The forecast for `place`. Rejects when the service cannot be reached or answers badly. */
  forecast: (place: Place, signal?: AbortSignal) => Promise<Forecast>;
  /** The device's own position, after the visitor allows it. Rejects when refused or unavailable. */
  locate: () => Promise<Place>;
}
