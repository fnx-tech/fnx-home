# clock

The clock card (id `clock`, formerly `date-time`). Free size from 2x2 to 6x12, locked to three shapes (FT-C3 c): the square (1:1, the face alone, the digital face with its short date), the tall rectangle (1:2, the face over the information) and the wide rectangle (2:1, e.g. 4x2, the face beside the information). Starts as 2x4. Nothing fetched, `outside` empty.

## Faces

`options.face` (stored ids; the visitor sees the names in brackets): `digital` (Digital), `classic` (Classic analog: the numbers 1-12 in Western digits, 60 ticks, a fine bezel), `modern` (Analog: no numbers, an inverted dial, the text colour with hands in the page colour), `ring` (Elegant: hours and minutes split by a thin line, the day number and short weekday under them, a ring that fills with the seconds of the minute).

The faces are the card's one drawn part (FT-U1 b), SVG drawn here because Fenix has no clock face: `DigitalFace.tsx`, `AnalogFace.tsx`, `RingFace.tsx`. Colours come only from brand roles through classes (`fill-cards-surface`, `fill-text`, `fill-background`, `stroke-text`, `stroke-text-muted`, `stroke-primary`, `fill-primary`); no hex or rgb (B1), so every face follows light, dark and the picked style. The SVG `text` in the faces takes `fontSize` and `fontWeight` as attributes: part of the drawn faces, an exemption like the colours (FT-U1 b). The analog SVGs are `direction: ltr` so the numbers do not flip on an Arabic page; the digital face's text follows the page direction, so "م" sits after the time in Arabic.

## Its own background

A clock is never transparent: each face draws its own background as part of the face, never relying on the card frame behind it. The digital face is a rounded tile in the card colour, the classic face a card-coloured disc in a fine bezel, the analog face a disc in the text colour (inverted), the elegant face a card-coloured disc around the ring. In either rectangle one backdrop sits behind the face and the information: a rounded tile for digital and classic, a capsule that follows the round dial for analog and elegant (`Backdrop` in `ClockCard.tsx`). Corners are a percent of the width, halved in the wide rectangle whose short side is half its width, so the shape holds at any size.

`options.faceColor` replaces that background with a pale swatch from Fenix `ColorSwatchPicker` (highlight mode, css form, no custom colour). The swatches follow the theme, so the hands and digits keep their contrast in light and dark; with a colour the analog face's ink turns back to the text colour. The picked colour is the visitor's own (B1 a2, FT-C7 b). `readOptions` keeps only the values the picker stores (a brand role, or a role mixed with the background).

## Shapes

- Square: digital = the time and the short date under it ("Wed, Jul 15, 2026"), drawn only where the date would be set at 9 px or more (`dateLevel` in `shape.ts`, by the box's real size from `useBoxSize`; where the box is not measured the date stays). English is one line from 102 px. Arabic is two lines, the weekday ("الأربعاء") and under it the date ("23 كانون الأول 2026"): the whole date from 112 px, day and month only ("23 كانون الأول") from 87 px, no date under that. Classic and analog draw no date; elegant draws the day and short weekday under the time and nothing else, only where they are set at 9 px or more (`ringDateFits`: a 106 px box). The Show switches that change nothing for the face and size (`liveShowKeys`: weekday and day for elegant, none for classic and analog, none for a digital or elegant square without room; for an Arabic digital square with room for day and month only, all but the year) are disabled in the options part, with the hint "The date shows on wider sizes." (`card.clock.show.hint`); the part gets the card's box (cells and px) as `box` from the options sheet. Both rectangles show every switch.
- Tall rectangle (`isTall`, h >= 2w): the face in the upper square; the lower square holds the weekday, the Gregorian date with its month inline, the Hijri date with its month inline (never a separate month row), and the city when it is not the device, centred.
- Wide rectangle (`isWide`, w >= 2h): the face in the start square (left in English, right in Arabic, following the page direction), the same information in the end square, set to the start edge.
- With nothing to show, a rectangle draws the face alone.

The information is laid out once at a fixed size and scaled with the card by an SVG box (Fenix Text stops at 5xl), so a 2x4 and a 6x12 look the same.

## Options (`options.ts`, version 3)

`face`; `faceColor` (`''` = the face's own); `showWeekday`, `showDay`, `showMonth`, `showYear` (all true); `hour12` (false; digital and elegant only, FT-W3); `place` (`'device'`, or a city id from the platform list; the zone comes from the city). `readOptions` fills anything missing or wrong from the defaults. `upgradeOptions`: version 1 stored an IANA `timeZone`, which becomes the first city with that zone, else the device; version 2 had no `faceColor`, filled with `''`.

The options part is `OptionsPart.tsx`, Fenix parts only: Select (face), ColorSwatchPicker (face colour, with "The face's own" as the no-colour swatch), FieldSet of Switches (show weekday, day, month, year; disabled per `liveShowKeys`, with a `FieldDescription` hint), ToggleGroup (24-hour or AM/PM, shown for digital and elegant), Combobox (place, from `listPlaceOptions`).

## Time

Formatting is in `format.ts` only (W2): Fenix `formatTime(date, zone, { hour12, locale })` and `formatMonthName` / `formatLongDate` with the zone (Hijri = Umm al-Qura, Western digits: FT-W3; AM/PM is "ص / م" in Arabic). Day, month and year are put together in `gregorianDate` so the options can drop any of them; the order follows the language. In Arabic the Gregorian date uses Fenix's `iraqi` names. The weekday and month number in the zone come from `zonedParts` (Intl). Weekdays are word keys (`weekday-0..6` from Sunday, `weekday-short-0..6`). There are no month words: months come from Fenix. `zonedParts` keeps one `Intl` formatter per zone.

## Ticking

`useNow(everySecond, frozen)` from `platform/time/useNow` (shared with Time gap): every second for the analog and elegant faces, every whole minute for the digital face. The second hand turns forward only (epoch seconds, no rewind at 59 to 0) and sweeps with a one-second transition into the next second; the last drawn second is kept in state (no ref read while drawing, React Compiler style). With reduced motion (`useReducedMotion`) it has no transition and jumps each second.

## Stored data

The platform keeps the options at `card.clock.options` under version 3. The id changed from `date-time` to `clock`; `src/features/home/defaultLayout.ts` and `home.test.tsx` still name `date-time` (Task 8b / Claude).

## Right-click menu

Clock face (a submenu: digital, classic, analog, elegant) and an AM/PM switch; both change the card's options.
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
