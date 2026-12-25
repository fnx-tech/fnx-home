# time-gap

The Time gap card: one vertical list, a row per city, or the cities side by side on a wide card. Width free from 3 to 20, height from 1 row to 9, one row at a time (FT-C3 a, b), start 3x3, whatever the number of cities. The only outside address is Open-Meteo's city search (`geocoding-api.open-meteo.com/v1/search`), contacted only when the visitor types a city name in the card's options; the card itself fetches nothing.

Each row is a city the visitor picked: a day/night icon, its name in the current language, its time now and, under it, the gap to the device's time ("+3 h", "−1 h 30 min", "+45 min", "same time"), stacked at the end so the name keeps room in the three squares, with "tomorrow" or "yesterday" under the name when its date differs from the device's and the note fits whole in the name's column (it is left out, not cut, where it does not). The gap is computed live in the browser from the city's IANA time zone with `Intl`; no time service is called. The list is a Fenix `ScrollArea` whose inner wrapper is a centred flex column: few rows sit in the middle of the card, and when the cities do not all fit the height (down to one row at height 1) the list scrolls. The time renews on each whole minute, and not at all in a preview.

## The card's own face

`face: 'none'`: under Default the list draws itself (`Face` in `TimeGapCard.tsx`), so it never looks like Solid. A tall tile with the cards group's largest corner (`rounded-cards-2xl`), outline and a small shadow, filled with `bg-cards-surface` washed from a day sky at the top to a night sky at the foot (`palette-sky-soft` to `palette-indigo-soft`, 45 %, the most that keeps every text tone AA on every Fenix brand). Along the start edge runs a gutter (`bg-surface-inset`, the look's own tone) under the icon column, and through the day/night icons runs the meridian, a hairline (`bg-border`) that stops short of each icon and does not run past the first and last city; the rules between rows start after it. The padding is `py-2` (`py-1` at 3x1, where each row is as tall as the box so one whole row shows) with no start padding, so the icon column fills the gutter; the end padding is `pe-3`.

- Solid: the platform draws a Fenix Card and the face steps aside (the rows keep the Card's padding; the meridian stays, it is part of the rows).
- Transparent: only the outline and the meridian stay; no fill, shadow, wash or gutter.
- Colour: the picked colour (`box.surfaceColor`) replaces the fill, the wash and the gutter.

A card wider than 3 squares and wider than tall (`isWide` in `TimeGapCard.tsx`) sets the cities side by side instead, with no meridian or gutter: each city is as wide as its words, its day/night icon and name over its time (the figure, in the display face) over the gap badge and the "tomorrow" or "yesterday" note, all centred. The cities sit together in the middle of the face with a vertical rule between them, never stretched across it. A face too short to stack them (one square high in most densities) puts each city on one line in the same order; a narrow face drops the note, then the icon, then the badge, as the small list drops its badge at one row. When the cities do not all fit side by side, each takes an equal slot, as many as fit with at least two at once where the width allows, and the slots fill the face exactly, so the row scrolls sideways (Fenix horizontal `ScrollArea`, snapping) and every stop shows whole cities. City names wrap at spaces only and end in an ellipsis; a word is never cut.

### Type that grows with the box

`scale.ts` holds the steps both faces grow in; the card measures its face in px (`platform/cards/useBoxSize`), so the step follows the real size at every grid density. The vertical list's step 0 is the small list above, unchanged; a box three squares wide and up to four high always draws it. A larger box takes the largest step whose rows all fit its height and whose longest row fits its width: the name, the time (in the display face from step 1), the badge, the icon, the gutter, the meridian's gap round the icon and the rules' inset grow together, up to a `5xl` time. The wide face takes the largest step whose cities all fit, up to a `5xl` time too. Fenix `Text` stops at `5xl`; past it, a face with room to spare is drawn larger as a whole with CSS `zoom` (content and gutter together, so the rows still fill the face), in steps of 1.25, 1.5, 1.75, 2, 2.5 and 3 (`ZOOMS`, `zoomFor`): the wide face while its row stays within 90 % of the width and 60 % of the height (20x9 at 1.75, 16x7 at 1.5; 16x3 keeps the plain step), the list while its rows fit the width and 90 % of the height (7x9 at 1.25), and never once a name came out cut.

The small list's meridian column and gutter also step aside wherever a name or its "tomorrow" or "yesterday" note would be cut or left out beside them (`smallListNarrow`, from the same width estimates), e.g. 3x3 at 40 px squares with a 24 px gap (168 px); the usual 200 px keeps them.

## Options

`options` (version 2): `{ cities: PickedCity[] }` in display order, each `{ id, timeZone, latitude, longitude, name: {en?, ar?}, detail: {en?, ar?} }`. A searched city is saved whole (id `geo-<Open-Meteo id>`), with its name and "Region, Country" in both languages: the search gives one, and picking the city fetches the other once (`/v1/get`); if that call fails the one language stays and the other falls back to it. The default is London, Dubai, New York (from the platform list `platform/places`). Malformed entries (no name, unknown time zone) and repeats are ignored when drawing. Version 1 stored platform city ids; `upgradeOptions` maps each to the new shape with its timezone and both names, dropping unknown ids.

The options sheet draws `TimeGapOptionsPart`: a Fenix `Combobox` with server search (`platform/places/geocode.ts`: 300 ms debounce, from 2 characters, 10 results, labelled "City, Region, Country" in the page language) to add a city (at most 8), and the picked cities as Fenix `Item` rows in a `SortableList` (drag or keyboard to reorder) with a ghost icon `Button` and tooltip to remove each. A locked copy shows the list but changes nothing.

## Where things live

- `card.tsx`: the definition and `render`.
- `TimeGapCard.tsx`: the container and the card's own face (`Face`); the scrolling, centred list of rows, or the empty state.
- `TimeGapRow.tsx`: one city as a row of the vertical list, with its piece of the meridian, drawn at the list's step.
- `TimeGapCell.tsx`: one city on the wide face, stacked or on one line.
- `GapBadge.tsx`: the gap badge both faces draw; `gapText` builds the gap from the words. `DayNight.tsx`: the sun or moon, named.
- `scale.ts`: the steps of both faces and the choice of a step from the face's px size. Its widths are estimates; `useCrowded.ts` watches the drawn result, and a wide row that overflows anyway goes to slots, a list whose name comes out cut goes a step down.
- `gap.ts`: the arithmetic. `gapBetween(at, zone, deviceZone)` reads both wall clocks with `Intl` for the same instant, so daylight saving and half-hour zones come out right; no fixed offsets are stored. `isDay` reads whether it is daytime there.
- The Open-Meteo client is `platform/places/geocode.ts` (FT-C4): `searchCities`, and `nameCityIn` for one extra lookup (`/v1/get`) on pick.
- The time renews on each whole minute through `platform/time/useNow` (shared with the clock card).
- `options.ts`, `TimeGapOptionsPart.tsx`: the options and their sheet part.
- Times are Fenix `formatTime(date, zone)`: 24-hour, Western digits in both languages (FT-W3). Gap words are templates (`{sign}{h} h`, `{sign}{h} h {m} min`) in the words files; Arabic uses `س` (hours) and `د` (minutes). The day/night icon and the gap badge carry spoken words ("Daytime", "3 h ahead of you").

Tests (`time-gap.test.tsx`) never touch the network (`fetch` is mocked; the client's own tests are in `platform/places/geocode.test.ts`). They fix the date and mock the device zone to Baghdad: a date-line gap, Tehran and Delhi, London against Baghdad in July and January, tomorrow/yesterday, Arabic digits, the minute tick, no tick in a preview, the free size, the centred list, the small list's unchanged step 0, the wide face (cities side by side, gathered not stretched, slots that fill the face), the steps of both faces, the search (debounce, two-character minimum, language), the options upgrade, the options part, and the face under each surface (own fill, wash, gutter and meridian under Default, outline only under Transparent, the picked colour under Colour, the platform Card under Solid).

## Right-click menu

Add a city… (opens the options sheet, where cities are searched).
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
