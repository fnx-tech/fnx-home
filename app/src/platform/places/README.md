# places

Cities and the visitor's location, shared by the cards (the weather card today; the clock, Time gap and Prayer times next). No network calls (FT-C4).

## The city list (plan C6)

`cities.ts`: 40 cities, each with `id` (kebab-case), IANA `timeZone`, `latitude` and `longitude` (4 decimals) and `name` in English and Arabic. The Arabic names are written as Arabic speakers write them, by meaning (FT-W1). The test opens every zone with `Intl.DateTimeFormat`, so a typo fails.

`places.ts`:
- `findCity(id)`: a city or undefined.
- `listPlaceOptions(language, deviceName, deviceZone?)`: the device first, under the name the caller gives (`t('place.device')`: "This device" / "هذا الجهاز" in the app words), with the device's zone, then every city by its name in the language, sorted in that language.
- `deviceTimeZone()`: the device's zone from `Intl`.

## The location (plan C7)

`location.ts`: the stored value under `place.location`, version 2: `{ kind: 'device', latitude, longitude }` or `{ kind: 'city', cityId, latitude, longitude }` (`cityId` is an id in the city list). `BAGHDAD` is the city `baghdad`, the default. Version 1 had `kind: 'baghdad'`; `readLocation` and `upgradeLocation` turn it into the city, so old saved values still read. `locationTimeZone(location)` is the city's IANA zone, undefined for the device (the browser's own zone applies).
`useLocation.ts`: `useLocation({ store?, legacyKey? })` returns `{ location, setLocation }`. Baghdad until set. With `legacyKey`, a value of the version 1 shape under that key is read when `place.location` is empty and written to it; a missing or unreadable old key is ignored and the old key is left in place. The weather card passes `card.weather.place`.

## The picker

`PlacePicker.tsx`: one Fenix `Combobox` offering "My location" first, then every city by its name in the page language (`listPlaceOptions`). It takes `location`, `onChange`, `locate` (the weather client's `locate`, so the picker never reaches the network), `language` and `labels` (a card passes its own words). Choosing a city sets it at once; choosing "My location" asks the device, and if it refuses the picker says so (`labels.denied`) and keeps the current place. The weather and Prayer times option sheets use it. `PlacePicker.test.tsx` covers it.

Storage is only through the device store (FT-T1).
