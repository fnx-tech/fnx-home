# weather

The Weather card, and the example every later card copies. Read this as a guide to how a fetching card is built (`contracts/card.md` has the contract).

## What it shows (FT-C3: each size is designed, not stretched)

| Size | Parts |
|---|---|
| 3×2 (start) | now: the large temperature with the condition's icon and word at the other end; the place with today's high and low; the status line ("Updated N minutes ago" or "Could not update"). |
| 4×2 | the temperature and its icon, the condition with today's high and low at the other end; feels-like, wind (an arrow turned the way it blows), humidity and today's chance of rain on one line; the place, the status and the "Use my location" button. |
| 4×4 | the 4×2's now with sunrise and sunset under the high and low; feels-like, wind, humidity and the UV index (the hours carry the rain); the next six hours (time, icon, temperature, chance of rain); the next three days (name, chance of rain, icon, high, low); the place, the status and the button. |
| 4×6 | more than the 4×4, not the 4×4 bigger: its now; nine values in a 3×3 grid (feels-like, wind, humidity, today's rain, UV, gusts, dew point, pressure at sea level in hPa, visibility in km); six hours at three-hour steps over the next 15 (six columns, the hour written short, "15", and read aloud in full); the next seven days as rows with the weekday's full name (the day's chance of rain steps aside in a face under 10.6 rem wide so the name keeps its room); the hour of today's UV peak and the moon's phase in words; the place, the status and the button. |

The card offers four sizes: the 4×6 is the owner's exception to FT-C3's three (FT-C3 e, 2026-10-22), on the condition that it shows more than the 4×4.

### The design (designed for 52 px squares with 4 px gaps)

The faces are about 164×108 (3×2), 220×108 (4×2), 220×220 (4×4) and 220×332 (4×6) px, with even 12 px padding (`p-3`), so the content is 140×84, 196×84, 196×196 and 196×308.

- One hero in every size: the temperature in the display face at Fenix `4xl` (bold, tabular), its unit `°C` small and raised (`sm` semibold) and read aloud as one value ("31°C", `WeatherTemperature.tsx`), with the condition's icon at 24 px.
- Everything else is Fenix `xs` (12 px, one 16 px line), set apart by weight: semibold for values, the place and today's high; medium for the condition and the day names; normal for times, lows and the status. The condition is `sm` in the 3×2's and 4×2's hero, where it costs no height. No muted tone: it lost contrast on a picked colour and on the paler skies; the chance of rain is the only colour (the info tone).
- Icons: 24 px for the hero, 16 px for hours and days, 12 px before a fact, a time or the high and low. A fact is named by its icon (`WeatherFact.tsx`: thermometer, wind arrow, droplets, umbrella, sun, wind, droplet, gauge, eye); its word is read aloud and is the tooltip.
- The 4-wide sizes share their hero and their last line (`WeatherFooter.tsx`: the place, the status, the locate button with a negative margin so it takes one text line); each larger size adds rows between them.
- Short faces (phone cells) through container queries: the 3×2 drops the status line and the 4×2 its facts below 4.5rem; the 4×4 drops the days below 12rem and the facts below 10rem, and its last two hours on a narrow face (below 11rem); the 4×6 drops the facts grid and the UV peak and moon line below 16.2rem, every other hour on a narrow face, and shortens the week by one day per 14 px it lacks.
- **At the default 52 px squares the 4×6 shows all seven days**: its parts sit 2 px apart at the least and its day rows are 14 px (3.5) apart, with 14 px icons, so the content needs about 18.75rem of the face's 19.25rem. Nothing is clipped and nothing scrolls.

## Its own design and the surfaces

`face: 'none'`: Default is the card's own design, not a Fenix Card. `WeatherFrame` in `WeatherCard.tsx` draws a window onto the sky: the sky (below) on the card colour is the surface, in the style's card corner (`rounded-cards-3xl`) with `p-3`, the card shadow (`shadow-surface`), the card fill on Default (`bg-cards-surface`), a pale sheen over the top half (`background` in light mode, a trace of `text` in dark) and a fine inset edge in the card line colour (`border-cards-line`). Text keeps the contrast the sky already gives it.

- Solid: no frame of its own; the platform's Card is the frame and the sky fills it, as before.
- Transparent: the same shape and padding, with no fill, sky, sheen, edge or shadow; only the content.
- Colour: the same window filled with `box.surfaceColor` (the visitor's own, B1 a2, FT-C7 b), with the edge and shadow and no sky.

Tests: "its own design under each surface" in `weather.test.tsx` (`data-part="frame"`, `data-surface` = `sky`, `none` or `colour`).

## The sky behind the content

The card draws its own sky (`WeatherSky.tsx`, from the plain scene `weatherScene.ts` works out):

- The time is the real time at the card's place (the forecast's time zone), and the day is that place's own: sunrise and sunset come from the Open-Meteo day (06:00 and 18:00 when missing).
- The colour moves through night, dawn, day and dusk: two gradient layers, the later one over the earlier at the share of the way between them.
- The sun, the moon and the clouds hang in one band along the top edge: the frame's top padding (`h-3` against the frame's `p-3`), the only strip with no text in every size and language. Each shows only its underside below the edge: the sun a warm disc with a soft light spreading along the edge, the moon a pale disc in its real phase, a cloud a row of round puffs.
- The sun moves along the band from sunrise at the left to sunset at the right, orange near either end; between sunset and sunrise the moon moves the same way. The stars are spread over the upper sky (fewer in twilight and behind clouds).
- The weather now (`conditions.ts` gives each code a sky): a few clouds, more clouds, a closed bank of clouds with a grey veil when overcast, fog bands, rain, snow; the sun and moon dim behind a heavy sky.
- Colours come from brand roles only: the soft palette roles for the sky (pale in light mode, deep in dark mode, so the text keeps its contrast in every style), `surface`, `text-muted` and `text` for the bodies, with `dark:` where a body must change between the modes. The picture is not mirrored in Arabic (the band is `dir="ltr"`); the sun goes left to right as seen facing south.
- Motion: the scene moves on with the card's minute clock (`now` from `useWeather`). Clouds drift over minutes, a few stars twinkle, rain and snow fall slowly: SVG animation of transform and opacity only (B2a). A preview (`box.preview`) and reduced motion draw the still scene, with no animation at all.
- The picture's units follow the card's cells (`box.w`, `box.h`); the band's bodies are drawn in the band's own units, so they stay round at every size and density.

This replaces the page sky (`SkyPreview`) the card used to draw at 40%: that one followed the visitor's page sky, not the weather or the place's sunrise. Rule note: FT-U1 b names the clock faces as the only drawn parts; the sky is a second one and the rule needs the owner's amendment.

## Where things live

- `card.tsx`: the definition (id, sizes, `outside`) and `render`, which hands the app's client to the container. The only file that names the real client.
- `WeatherCard.tsx`: the container (K4). Picks the part for `box.size` from a table, owns the loading, failed and empty states, draws the sky (`WeatherSky`). Takes `client` and `store` as props so a test passes a mock client and a memory store.
- `useWeather.ts`: the data hook. Place, last answer, the fetch, the 30-minute refresh, "Use my location".
- `weatherView.ts`: the words and formatted values every size needs, as one plain object (K3c). Parts receive it and render only (K3).
- `WeatherSmall.tsx`, `WeatherMiddle.tsx`, `WeatherLarge.tsx`, `WeatherTall.tsx` (4×6): one part per size. `WeatherTemperature.tsx`, `WeatherFact.tsx`, `WeatherHours.tsx`, `WeatherSun.tsx`, `WeatherFooter.tsx`, `WeatherStatus.tsx`, `WeatherLocateButton.tsx`, `WeatherIcon.tsx`, `WeatherHighLow.tsx`: pieces they share.
- `weatherScene.ts`: the sky's scene at a moment (phase, sun, moon, stars, weather), plain values, and `moonPhaseAt`, which the 4×6's moon line shares. `WeatherSky.tsx`: draws it.
- `conditions.ts`: WMO weather code to condition word key, icon name and sky (a table, K2). `format.ts`: the one place for numbers and times (W2). `stored.ts`: the card's store keys and versions (`card.weather.place` is only the old key), Baghdad from the platform, the 30-minute constant.
- `words/en.json`, `words/ar.json`: every word, including the 28 weather codes (grouped into 20 condition words), weekdays, the eight moon phases and the status lines. Pressure is in hPa, written «مليبار» in Arabic (the same number, the unit Arab weather reports print).

## Options

The options sheet holds one control, the place picker (`WeatherOptionsPart.tsx`, `platform/places/PlacePicker`): "My location" or one of our cities, in the page language. The card has no options of its own (`options.defaults` is empty); the choice is the platform's shared location. There is no city selector on the card face; the locate icon button stays. The place name on the face is the city's name in the page language, or "My location".

## The client (FT-C4)

The card's parts never call the network. The weather comes through the `WeatherClient` interface in `src/platform/weather/` (`forecast(place, signal?)`, `locate()`); the card receives it as a prop. Moving or swapping the client changes `card.tsx` only. The contract check scans every `.ts`/`.tsx` in a card folder for `fetch`, so a client cannot live inside the card folder; that is why it is in `platform/`.

## Last data and refresh (FT-C6)

- Stored under `card.weather.data` (version 3) as `{ placeKey, forecast }`; a version 1 or 2 answer is kept as it is and shown without the newer values (and with six hours instead of 24) until the next fetch; the store keeps the time it was written. The place is the platform's shared location, `place.location` (`src/platform/places/`; the city Baghdad until the visitor picks another city or gives their location). A choice saved under the old key `card.weather.place` is read once, written to `place.location`, and the old key is left alone.
- On opening, a saved answer for the current place is shown at once, with "Updated N minutes ago" (Fenix `formatTimeAgo`, so Arabic plurals and Western digits come from Fenix).
- A fetch starts when there is no answer for the place, or 30 minutes after the last try (answer or failure). A clock ticks once a minute to notice it. A place change fetches at once and drops the try still running for the old place.
- A failed fetch keeps the last answer and shows "Could not update". With no saved answer at all, the card says the weather is not available.
- A refused location keeps the current place and says so.

## Outside address (FT-C5)

`https://api.open-meteo.com/v1/forecast`, declared in `card.tsx` with the reason and when. Nothing else is contacted. The 4×6 added fields to the same request (gusts, dew point, pressure, visibility now; UV by the hour; eight days instead of seven), not a new address.

## Copying this card

Keep the same split: a definition, a container that takes its client and store as props, a data hook, a view function that turns raw values into words, one part per size, a client behind an interface outside the card folder. Start with the test: mock the client through its interface, never the module (Q2).

## Choices to know

- Icons are `lucide-react` icons imported by name in `WeatherIcon.tsx`. The Fenix `LucideIcon` loads icons through `lucide-react/dynamic`, which Vitest cannot resolve (Node ESM needs the extension), so the card cannot be tested with it. `lucide-react` is installed (a dependency of Fenix UI) but is not in the app's `package.json`.
- Times of the hours are the place's own local time, 24-hour; temperatures are whole °C. Digits are Western in both languages.
- "Updated" is shown in the card's two languages through Fenix's own formatter; the card has no plural rules of its own.

Tests: `weather.test.tsx` (client mocked; fake timers for the refresh). The client's own tests are in `src/platform/weather/`.

## Right-click menu

Refresh (fetches now, through the card command `refresh` that `useWeather().refresh` answers) and Change place… (opens the options sheet).
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
