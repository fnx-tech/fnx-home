# prayer-times

Fajr, sunrise, Dhuhr, Asr, Maghrib and Isha for today at the platform location, the next one marked, with a countdown to it. Computed on the device; the card contacts no outside address (`outside: []`, FT-C4, FT-C5).

## Sizes (FT-C3)

| Size | Parts |
|---|---|
| 2x1 | the next prayer only: name over time (kept whole), the countdown beside them (`Text`, wraps when the tile is narrow) |
| 6x1 (start) | all six in one row, each name over its time, the next one in the primary tone and `aria-current`; in a box too narrow for six times with 8 px between them, only the next prayers that fit, whole (`useFitCount` on the times' real widths; 6x2 the same) |
| 6x2 | one column per prayer: a small drawn sky (`PrayerScene`) over its name and time. The current prayer's sky moves gently; the next one is ringed in the primary tone, `aria-current`, with the time left under it in a Fenix `Badge` |

Times use Fenix `formatTime`, 24-hour, Western digits (FT-W3), in the chosen city's own time zone (Baghdad by default) and in the device's zone for a device position. The countdown (2x1 and the 6x2 badge) is the short form, renewed every whole minute: "in 2H 53M", "in 1H", "in 53M"; in Arabic «بعد 2س 53د». The unit letters are words (`card.prayer-times.hours` / `.minutes`: `{n}H` / `{n}M`, `{n}س` / `{n}د`), the digits stay Western (FT-W3). After Isha the next prayer is tomorrow's Fajr, the Fajr column is marked and shows tomorrow's time in 6x1 and 6x2. The current prayer is the last one whose time has come today, or last night's Isha before Fajr.

## The card's own face

`face: 'none'`: under Default the card draws itself (`PrayerFace.tsx`), so it never looks like Solid. A capsule in the one-row sizes (`rounded-cards-3xl`) and a deep-cornered tile at 6x2 (`rounded-cards-2xl`), the cards group's corners so every Fenix style shapes it, with the cards group's outline and a small shadow. The fill is `bg-cards-surface` washed with the day's light in reading order (right to left in Arabic): each prayer's soft palette colour under its own column (Fajr and Isha indigo, sunrise orange, Dhuhr sky, Asr yellow, Maghrib rose); in 2x1 only the next prayer's colour, fading in from the start edge. The wash is 45 % over the card colour, the most that keeps the foreground, muted and primary text tones AA on every Fenix brand in light and dark (worst case 4.58:1).

- Solid: the platform draws a Fenix Card and the face steps aside (the content keeps the Card's padding).
- Transparent: only the outline stays; no fill, shadow or wash.
- Colour: the picked colour (`box.surfaceColor`) replaces the fill and the wash.

## Drawn part: the prayer skies (FT-U1 b)

`PrayerScene.tsx` draws one small sky per prayer in SVG, decorative and `aria-hidden`: Fajr deep blue with the first light on the horizon, the sun on the horizon at sunrise, high at Dhuhr, lower with warm light at Asr, setting in sunset colours at Maghrib, and the moon and stars at Isha. Colours come from theme tokens only: the sky gradients are the weather card's, shared through `platform/sky/skyPalette.ts`; the bodies use the palette, card and foreground roles, so the text under them keeps its contrast in light and dark.

- Motion: only the current prayer's sky moves, with slow CSS loops of transform and opacity (the body rises and settles over 9 s, its glow breathes over 7 s, the stars twinkle). Nothing moves in a preview (`box.preview`) or under reduced motion: the loops are not rendered at all, and a `prefers-reduced-motion` rule stops them as well.
- Surface: under Transparent and Colour (`box.surface`) the skies draw no fill, only the sun, moon, stars, glow and horizon line.

## Options (contract section 1)

`options.version` 2 (`upgradeOptions` keeps a version 1 method and school and adds the reminders), `defaults`, and a `Part` (`PrayerOptionsPart`): a Fenix `Combobox` (the place picker), a Fenix `Select` for the calculation method and a `ToggleGroup` for the Asr school, shown only for the general methods (see below), then the reminders. The options sheet also holds the place picker (`platform/places/PlacePicker`): "My location" or one of our cities; it sets the shared location, so the weather card follows it. `locked` disables every control. The card reads `box.options` through `readOptions`, so a missing or unknown value falls back to the default.

| Method | adhan |
|---|---|
| Muslim World League | `MuslimWorldLeague` |
| Egyptian | `Egyptian` |
| Umm al-Qura | `UmmAlQura` |
| Karachi | `Karachi` |
| Tehran | `Tehran` |
| Iraq – Shia Endowment (Jafari) | `Other`: Fajr 16°, Isha 14°, Maghrib at 4° |
| Iraq – Sunni Endowment | `Other`: Fajr 18°, Isha 17°, `methodAdjustments` fajr 0, sunrise -1, dhuhr +5, asr +3, maghrib +3, isha 0 |

### Iraq – Shia Endowment (Jafari), id `iraq-shia`

The Leva Institute (Qum) Jafari method. Sources: AlAdhan's method list (`api.aladhan.com/v1/methods`, method 0 "Shia Ithna-Ashari, Leva Institute, Qum": Fajr 16, Isha 14, Maghrib 4), and its Baghdad timings (`api.aladhan.com/v1/timings/<dd-mm-yyyy>?latitude=33.3152&longitude=44.3661&method=0`), read 2026-10-22. No Shia Endowment or Sistani-office table was reachable, so the check is against that calculator. Ours versus AlAdhan (Fajr, Sunrise, Dhuhr, Maghrib, Isha) is identical on 15 Jan, 21 Mar, 15 Jul and 22 Oct 2026. Asr is not compared: AlAdhan's is 1 to 2 minutes different from adhan's (14:58 vs 14:59, 15:36 vs 15:38, 15:53 vs 15:52, 14:57 vs 14:55), and the Asr school is the visitor's option anyway.

### Iraq – Sunni Endowment, id `iraq-sunni`

The Endowment publishes no angles. dws.gov.iq is a single-page app; its Prayer times page reads the Endowment's own service, `https://eldwanapp.jeeteak.com/api/prayer-times?date=YYYY-MM-DD` (one day per call, Baghdad), read 2026-10-22. We read 14 dates across 2026 (1 Jan, 15 Jan, 15 Feb, 1 Mar, 21 Mar, 15 Apr, 15 May, 21 Jun, 15 Jul, 15 Aug, 23 Sep, 22 Oct, 15 Nov, 21 Dec) and fitted adhan's `Other` for Baghdad (33.3152, 44.3661, Asia/Baghdad): Fajr 18°, Isha 17° (the Muslim World League angles), Maghrib at sunset, and fixed minutes fajr 0, sunrise -1, dhuhr +5, asr +3, maghrib +3, isha 0. The Asr is the Shafi'i (standard shadow) one: the Hanafi one is 37 to 73 minutes off.

Result: 73 of 84 values to the minute, the other 11 one minute off (none more). Isha matches on all 14 dates; Fajr, Dhuhr, Asr and Maghrib on 12 of 14; Sunrise on 8 of 14. A whole-minute adjustment cannot remove the rest, so the Endowment's rounding differs a little from adhan's. Computed/published, `(+1)` is ours one minute later:

| Date | Fajr | Sunrise | Dhuhr | Asr | Maghrib | Isha |
|---|---|---|---|---|---|---|
| 01 Jan | 05:38/05:38 | 07:05/07:05 | 12:11/12:11 | 14:51/14:51 | 17:09/17:09 | 18:29/18:29 |
| 15 Jan | 05:39/05:39 | 07:05/07:05 | 12:17/12:17 | 15:02/15:02 | 17:21/17:21 | 18:40/18:40 |
| 15 Feb | 05:23/05:23 | 06:46/06:45 (+1) | 12:22/12:22 | 15:26/15:26 | 17:50/17:50 | 19:06/19:06 |
| 01 Mar | 05:09/05:08 (+1) | 06:30/06:30 | 12:20/12:20 | 15:34/15:34 | 18:02/18:02 | 19:17/19:17 |
| 21 Mar | 04:42/04:42 | 06:04/06:04 | 12:15/12:15 | 15:41/15:41 | 18:18/18:18 | 19:33/19:33 |
| 15 Apr | 04:06/04:05 (+1) | 05:32/05:31 (+1) | 12:08/12:07 (+1) | 15:44/15:44 | 18:36/18:36 | 19:55/19:55 |
| 15 May | 03:27/03:27 | 05:02/05:01 (+1) | 12:04/12:04 | 15:45/15:45 | 18:58/18:59 (-1) | 20:25/20:25 |
| 21 Jun | 03:10/03:10 | 04:53/04:52 (+1) | 12:09/12:09 | 15:51/15:51 | 19:18/19:18 | 20:52/20:52 |
| 15 Jul | 03:24/03:24 | 05:03/05:03 | 12:14/12:13 (+1) | 15:55/15:55 | 19:16/19:16 | 20:46/20:46 |
| 15 Aug | 03:55/03:55 | 05:24/05:24 | 12:12/12:12 | 15:51/15:51 | 18:52/18:51 (+1) | 20:13/20:13 |
| 23 Sep | 04:28/04:28 | 05:50/05:50 | 12:00/12:00 | 15:24/15:25 (-1) | 18:01/18:01 | 19:16/19:16 |
| 22 Oct | 04:49/04:49 | 06:11/06:12 (-1) | 11:52/11:52 | 14:58/14:59 (-1) | 17:24/17:24 | 18:39/18:39 |
| 15 Nov | 05:08/05:08 | 06:32/06:33 (-1) | 11:52/11:52 | 14:43/14:43 | 17:03/17:03 | 18:21/18:21 |
| 21 Dec | 05:33/05:33 | 07:01/07:01 | 12:06/12:06 | 14:44/14:44 | 17:02/17:02 | 18:23/18:23 |

The Endowment's own service is a mobile-app back end that its website calls; it is not a printed timetable, and we found no second source naming the Endowment. The card itself still contacts nothing.

**Defaults (decided by the owner):** Iraq Shia Endowment (Jafari), `iraq-shia`, with the Shafi'i (standard shadow) Asr school, which is the one Jafari uses. `options.version` stays 1: a method or school a visitor saved is kept, and only a box with nothing saved follows the new default.

### Asr school and the Iraqi methods

The Asr school field is hidden for `iraq-shia` and `iraq-sunni`, and `compute.ts` ignores the stored school for them (`methodHasSchool`): Jafari uses the standard shadow, and the Sunni Endowment's times were fitted with the standard shadow. A stored `hanafi` therefore cannot change their Asr.

## Prayer reminders

Options `reminders`: `on` (default off), `minutesBefore` (0, 5, 10, 15 or 30; default 10), `prayers` (the six as a checklist; default all but Sunrise), `sound` (default on), `notify` (default off). The options part uses a Fenix `Switch`, `Select`, `Checkbox`es, and a note that reminders work while the homepage is open in a tab. Turning `notify` on asks `Notification.requestPermission()` (only when the permission is still undecided); if it is denied, a short note shows and the switch stays off. Below them an outline `Button` with a bell icon ("Test reminder") fires a reminder now for the next prayer with the current settings, through the same `announce` function the scheduler uses: the chime if sound is on (played first, inside the click), the notification if notify is on (permission asked first if undecided; the denied note shows if refused). With sound and notify both off it is disabled, with the hint "Turn on sound or notification to test".

`usePrayerReminders` (called by `PrayerTimesCard`) keeps one timeout for the next reminder, worked out from the computed times of yesterday, today and tomorrow. It renews after each reminder, on any change of options or place, and on `visibilitychange`: when the tab shows again, a reminder under 2 minutes late still fires and an older one is skipped. Never in a preview (`box.preview`). A module-level guard lets only one mounted card schedule (a second card does nothing, and does not take over if the first unmounts); fired reminders are remembered at module level so an options change cannot repeat one.

The minutes-before sound (`chime.ts`) is three sine notes with a soft envelope from the Web Audio API: no file, nothing loaded. If the browser blocks audio before a user gesture, nothing sounds and nothing is raised. The notification reads "Asr in 10 minutes" / «العصر بعد 10 دقائق» (plural form from the minutes words), with the icon `/icon-192.png` (`REMINDER_ICON`).

## The athan

Options `reminders` also hold `atPrayer` (`chime`, `athan` or `nothing`; default `nothing`), `muezzin` (`standard-1`, `standard-2`, `fajr`, `shia`; default `standard-1`) and `volume` (0 to 100, default 70). Options version 3; `upgradeOptions` reads older boxes the same way as `readOptions` (saved values kept, missing ones take the defaults).

- **When.** The "X minutes before" reminder stays the chime (and the notification). The prayer time itself gets a second reminder when `atPrayer` is not `nothing`: the athan, or the chime. With "At the prayer time" (0 minutes) there is only one reminder; the athan replaces its chime, while the sound switch, the notification and `nothing` behave as before. It plays only while the page is open, and (browser rule) only after the visitor has clicked the page once; a blocked `play()` is swallowed, like the chime.
- **Recordings.** `public/athan/standard-1.mp3` (1,448,294 bytes; "The Adhan - Muslim Call to Prayer", Atcovi, CC BY-SA 4.0) and `public/athan/standard-2.ogg` (1,229,032 bytes; "Beautiful adhan", CC0), both from Wikimedia Commons, byte for byte the originals: no ffmpeg was available, so they are not re-encoded (both under 1.5 MB). Credit and links are in `public/athan/ATTRIBUTION.md` and shown in the options sheet under the chosen recording. Fajr and Shia have no licensed recording yet: they are listed but disabled ("coming soon") and a saved Fajr or Shia choice sounds the chime (`soundAtPrayer`).
- **Loading.** `athan.ts` makes an `Audio` element only on first use: when a recording is picked in the options (`preloadAthan`) or played. Opening the page or the sheet loads nothing. Later visits use the browser cache; the service worker also saves the files after the first fetch, as it does any listed file.
- **Options.** "At prayer time" (Chime / Athan / Nothing toggle), the muezzin `Select`, a Fenix `Slider` for the volume, the credit, and Test reminder (plays the athan when it is chosen; with notify and more than 0 minutes the test shows no notification). A Stop athan button shows beside Test while it plays, and the right-click menu has Stop athan only while it plays.
- `athan.ts` holds the choice logic, the playing state and the recordings list (`useAthanPlaying.ts` is its hook); `usePrayerReminders.ts` `announce(id, input, when)` and `announceTest`.

## Dependency

`adhan` 4.4.6, license MIT, no network, installed as the app's one new dependency for this card (`npm install adhan`).

## Where things live

- `card.tsx`: the definition. `PrayerTimesCard.tsx`: the container (shared location from `platform/places` `useLocation`, options, minute tick, picks the part for the size). `PrayerFace.tsx`: the card's own face under each surface.
- `compute.ts`: the six times and the next one, from adhan. `prayerView.ts`: names, formatted times and the countdown as one plain object. `options.ts`: methods, defaults, reading options.
- `usePrayerReminders.ts`, `chime.ts`, `athan.ts`: the reminders (above).
- `PrayerParts.tsx`: one part per size. `PrayerScene.tsx`: the 6x2 skies. `PrayerOptionsPart.tsx`: the options sheet part. The per-minute clock is the shared `platform/time/useNow`.
- `words/en.json`, `words/ar.json`.

## Tests

`place.test.tsx`: the card shows a city's times in that city's zone (Tokyo, not the device zone), Baghdad by default, and a saved version 1 Baghdad reads as the city.

`prayer-times.test.tsx`: Baghdad on 15 July 2026, every method with both Asr schools, expected values computed with adhan itself. The three sizes, the countdown tick, the turn to tomorrow's Fajr after Isha (in 6x1 and 6x2), the 6x2 skies (one per prayer, hidden, only the current one moving, still in a preview and under reduced motion, no fill under Transparent and Colour, Isha current before Fajr), the short countdown in both languages (2x1 and the 6x2 badge), the face under each surface (own fill and wash per size, outline only under Transparent, the picked colour under Colour, the platform Card under Solid, the light right to left in Arabic), the Arabic names, and the options part (including locked). The two Iraqi methods: three Sunni dates to the minute and four within one minute against the Endowment's published times, and four Jafari dates against AlAdhan. Mid-July Fajr in Baghdad is 03:14 to 03:26 (the 04:00 to 05:30 range fits spring and autumn, not July); Maghrib is 19:13 (19:33 with Tehran's angle).

`reminders.test.tsx` (fake timers, mocked `AudioContext` and `Notification`): the defaults, the version 1 upgrade, firing the chime and the notification at the right minute (English and Arabic wording), rescheduling, sound off and no permission, blocked audio, nothing in a preview, one firing with two cards, an options change, the missed-reminder rule (fires under 2 minutes late, skipped after), and the options part (the switch, the checklist, the permission asked once, the denied note, the test button: chime and notification by the switches, disabled when both are off, permission asked or denied). Also in `prayer-times.test.tsx`: the Asr school field hidden for both Iraqi methods and shown for the Muslim World League, and the Iraqi Asr the same whatever school is stored.


`athan.test.tsx`: the choice logic and the Fajr and Shia fallback, the options version 3 upgrade, no load when the card or the sheet opens (and the load on picking), the athan at the prayer time with the chime still before, the 0-minute case, Test and Stop (button and menu), the credit, and the words in both languages.

## Right-click menu

Test reminder (the card command `test-reminder`: sounds and shows one reminder for the next prayer; greyed while sound and notification are both off) and Stop athan (only while it plays) and Calculation method… (opens the options sheet).
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
