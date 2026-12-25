# weather

The weather data client (FT-C4): the only code that reaches Open-Meteo (`https://api.open-meteo.com/v1/forecast`, free, no key) and the browser's geolocation. The Weather card declares the address in its own `outside` list (FT-C5).

## Use

- `WeatherClient` (`types.ts`): `forecast(place, signal?)` gives a `Forecast` (raw values: WMO codes, °C, km/h, percent, local ISO times). Now: temperature, feels-like, condition, day or night, humidity, wind speed and direction, UV index, precipitation, wind gusts, dew point, pressure at sea level (hPa), visibility (metres). The next 24 hours: temperature, condition, chance of rain. Today plus seven days: high, low, condition, chance of rain, highest UV and its hour (from the hourly UV index), sunrise and sunset. A value Open-Meteo leaves out (null) is undefined; `locate()` gives the device's `Place` or rejects when refused.
- `openMeteoClient`: the app's client. `createOpenMeteoClient({ fetcher?, geolocation? })` builds one over fakes, for tests.
- `parseForecast`: turns an Open-Meteo answer into a `Forecast`; throws when parts are missing.

Tests (`weather.test.ts`) pass fakes; nothing here is tested against the network.
