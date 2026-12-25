# fnx-home rules

The rules specific to fnx-home, the fnx.tools homepage. They build on Fenix UI's rules and never repeat them.
Read in this order: `using-fenix-ui.md`, then `app-rules.md`, then `app-state-management.md`, all inside the installed package (`app/node_modules/@fenix/ui/docs/architecture/`), then this file.
Ids carry the prefix `FT-`; importance and marks as in Fenix `app-rules.md` (C2). An id keeps its meaning and is never reused. Whoever edits this file first saves a dated copy in `docs/architecture/history/`.

Status: **in force from 2026-10-22** (Tammam: "continue"; drafted by Claude 2026-10-21). Amended 2026-10-22 (plan `docs/parked/2026-10-22-looks-card-options-clocks/2026-10-22-looks-card-options-clocks.md`, approved by Tammam): FT-C3, FT-C5, FT-N1, FT-N2, FT-W3 and FT-L1 changed; FT-C7, FT-C8, FT-L2 and FT-U1 added. Amended again 2026-10-22 (later the same day): FT-C3 and FT-L2 changed; FT-C9, FT-L3, FT-L4 and FT-P1 added. Amended a third time 2026-10-22: FT-C3, FT-C7 and FT-U1 changed; FT-C10 and FT-C11 added. Amended a fourth time 2026-10-22: FT-C3 e added (Weather's 4x6). Amended a fifth time 2026-10-22: FT-U1 b changed (the prayer card's skies). Amended a sixth time 2026-10-22: FT-U1 b changed (the day-night background's scenes). Amended a seventh time 2026-10-22: FT-C5 b added (background engines declare their outside addresses). Amended an eighth time 2026-10-22: FT-L5 added (grid density: 4 px between squares, 52 px squares, both adjustable). Amended again 2026-10-22: FT-C7 d added (text on the page background follows the background's tone). The texts before are in `docs/architecture/history/fnx-home-rules-2026-10-22.md`, `fnx-home-rules-2026-10-22b.md`, `fnx-home-rules-2026-10-22c.md`, `fnx-home-rules-2026-10-22d.md`, `fnx-home-rules-2026-10-22e.md`, `fnx-home-rules-2026-10-22f.md` and `fnx-home-rules-2026-10-22g.md` and `fnx-home-rules-2026-10-22h.md`, and `fnx-home-rules-2026-10-22j.md` before FT-C7 d. Amended again 2026-10-22: FT-U2 added (the homepage's own right-click menu); the text before is in `fnx-home-rules-2026-10-22k.md`. Amended the last time 2026-10-22 (Task 22 of `docs/parked/2026-10-22-later-features/2026-10-22-later-features.md`): FT-T1 a and FT-C5 a and c changed (our server's endpoints and the cards that use them); FT-W4, FT-S1, FT-S2, FT-D1, FT-D2 and FT-D3 added; the text before is in `fnx-home-rules-2026-10-22l.md`.

## FT-T. Tier

### FT-T1. fnx-home is local-first
The app's data and rules live on the device; there is no main backend (Fenix `app-rules.md` L1d). The app reads and writes its data only through the device store (`app/src/platform/store/`). Nothing else touches browser storage.
- a) Our server (`server/`) is not a backend for the app's data: it only answers what a browser cannot do alone (a visitor's IP, a feed browsers cannot read, a key that must stay secret, scraping). Its endpoints are fixed in `contracts/server.md`: `prices`, `visitor`, `page-info`, `announcements`, `usage` and `backup/*`. The app reaches them only through its one client, `app/src/platform/server/` (FT-S1); no other code calls them.
- b) The app keeps working with the server down: every part that uses it shows its last saved data.

*hard · test: Fenix checks plus `app/tests/checks/` (no direct storage outside the store)*

## FT-C. Cards

### FT-C1. A card is one folder
A card lives in `app/src/cards/<id>/` and holds everything it needs: its definition (id, the sizes it offers, its starting size), its parts, its words in every required language, its tests and a README. Deleting the folder removes the card; nothing else changes.

*hard · test: the card contract check (`app/src/platform/cards/`)*

### FT-C2. Cards are found, never listed
The app finds card folders by itself. No file lists cards by hand, and adding a card never edits a file outside its folder.

*hard · test: the card contract check*

### FT-C3. Each size is designed on its own
A card offers up to three sizes. Each size shows its own set of parts, decided on purpose (for example: Weather small shows now, large the next three days); a size is never the small one stretched.
- a) Exception, a free-size card: it gives a smallest and a largest size instead of up to three sizes, and lays itself out at any size between them (more or fewer parts, never a stretched one). Example: the favorites strip, whose icons flow in as many rows as fit. Its icon size defaults to Auto: the strip measures one line of large buttons and (when two lines fit its height) two lines of small ones, and draws whichever shows more sites without overflow, large on a tie; Small, Medium and Large stay as the visitor's manual choice.
- b) The free size may depend on the card's options: `freeResize` can be a function of them. Example: Time gap is one vertical list of cities, fixed 3 wide with free height from 1 row (up to 24); the list is centred in the card and scrolls when it is taller than the card. Any city can be added by search (Open-Meteo geocoding, from the card's options).
- c) A free-size card may lock its shapes with `ratios`. Example: the clock keeps three shapes at any size, locked by `freeResize.ratios`: square 1:1 (the face only), tall 1:2 (the face over the information) and wide 2:1 (the face beside the information, mirrored in Arabic).
- d) A card with up to three sizes names them. Example: Prayer times offers 2x1, 6x1 and 6x2.
- e) Exception, Weather's 4x6 (approved by Tammam, 2026-10-22): Weather offers a fourth size, 4x6, besides 3x2, 4x2 and 4x4, on the condition that it shows more than the 4x4 and not the same parts bigger (the air, the next 24 hours, seven days, the UV peak hour and the moon).

*standard · no test*

### FT-C4. Cards run in the browser only
A card holds no server code. It reaches outside data only through the app's data clients (`app/src/platform/`), never by calling an address of its own choosing from its parts.

*hard · test: the card contract check (no fetch in a card's parts)*

### FT-C5. A card declares its outside addresses
Every outside address a card contacts (an API it calls directly, such as Open-Meteo) is declared in its definition with the reason and when it is contacted. An address not declared is a bug.
- a) Exception, the favorites card: the icon of a site the visitor adds loads straight from that site in the visitor's browser (see FT-N1 a). The page-info endpoint on our own server, which reads a site's title and icon link, is the favorites card's declared outside address. It receives only the address the visitor typed and keeps no log.
- b) A background engine declares its outside addresses the same way, in `outside` of its definition (the video engine: motionbgs.com).
- c) A card that reads our server declares the endpoint's full address like any other (`https://fnx.tools/api/prices`, `/visitor`, `/announcements`; the favorites card's `page-info` is in a). The platform's own calls (`usage`, `backup/*`) belong to no card and are listed in `contracts/server.md` and FT-S1.

*hard · test: the card contract check (cards and background engines)*

### FT-C6. A card keeps its last data
A card that fetches keeps its last answer on the device with the time it was fetched, shows it at once on the next visit and offline ("Updated N minutes ago"), and keeps it when a fetch fails, saying so.

*standard · test: each fetching card's own tests*

### FT-C7. Card options
Each card or copy has one options store, `card.<id>.options`, versioned, kept through the platform (FT-T1); a card never reads or writes it itself.
- a) Every widget shares the surface choice, four ways: Default (the widget's own design; the card's spec `face` says whether that design has a frame: `card` draws a Fenix Card, `none` draws no frame), Solid (a Fenix Card), Transparent, or Colour (the picker). It is kept at `card.<id>.surface`, version 2; Default stores nothing. The platform draws it, never the card.
- b) The colour the visitor picks is data, not a design colour: it is recorded as one exemption under Fenix B1 a2, with the reason "the visitor's own pick".
- c) A card declares its own options (their defaults, version and upgrade) and, if it has any to show, an optional Part; the platform shows the Part in the options sheet under the surface choice.
- d) Text on the page background stays readable whatever the background. The background publishes its tone, dark or light (`data-backdrop-tone` on the root element): a day-night scene from its phase, pictures, videos and mosaic tiles measured when they load. The platform wraps what sits straight on the background (every card under Transparent, and under Default a `face: 'none'` card whose spec says `textOnPage`) in `OnBackdrop`: on a light page over a dark background the text takes Fenix's dark tokens (a nested Fenix provider under `.dark`); on a dark page over a light background, or when the tone could not be measured (a picture or video from a site that does not allow reading it), it keeps its tokens with a soft halo in the page's background token, because Fenix has no light theme inside a dark page. No fill, chip or badge is added; a card never reads the tone itself.

*hard · test: the card contract check (the options declaration) and the platform's own tests*

### FT-C8. Copies
A card may allow copies; a copy's id is `<card>-<name>` (for example `favorites-ai`; the visitor's own copies take a number as the name, `favorites-2`) and it has its own place, size and options store.
- a) A card may ship built-in copies and lock them: a locked copy's options do not change, except the keys the card lists as `openKeys`. Duplicate on a locked copy gives an editable copy.
- b) The copies a visitor makes are kept in `grid.copies`. Remove is offered for the visitor's copies only, never for a built-in one.

*hard · test: the card contract check and the platform's copies tests*

### FT-C9. Widgets: remove, add back, delete
Removing a widget (a card, a built-in strip or a visitor's strip) only hides it, and the page offers Undo. Nothing is deleted: its options, surface and place are kept (`grid.hidden`).
- a) The gallery adds a hidden widget back to the page, or adds a new empty strip.
- b) A widget that allows no copies (a single-instance widget) can't be added twice: while it is on the page the gallery shows it as on the page, with no add.
- c) Only a visitor's own strip can be deleted for good, from the gallery, with a confirmation. Built-in strips and plain cards are never deleted.

*hard · test: the platform's cards tests and `src/features/gallery`*

### FT-C10. Gallery previews
The widget gallery draws each card as a still picture: the box has `preview` (true). In a preview a card makes no fetch and runs no timer, shows no outside icons, and hides its options button (`openOptions` is undefined there). A card with nothing saved shows a built-in sample instead of its loading state.

*standard · test: each card's own tests*

### FT-C11. One card's failure stays in that card
The platform wraps each card in `CardBoundary`. A card that throws, or a part that fails to load, shows a short message with Retry in its place; Retry draws the card again. The rest of the page stays.

*hard · test: the platform's cards tests*

## FT-S. Our server and the browser extension

### FT-S1. The server is thin, and keeps nothing about a visitor
`server/` is PHP for shared hosting: one folder per endpoint (`prices/`, `visitor/`, `page-info/`, `announcements/`, `usage/`, `backup/`) on a shared skeleton in `server/lib/`. The contract with the app is `contracts/server.md`; a change to one is a change to the other in the same commit.
- a) It writes no access log and sets no cookies; a failure becomes a bare `500`. The host's own access log is on (owner, 2026-12-23); it is never joined to a visitor number, an email or a backup, and only tool visits are counted from it.
- b) It keeps nothing personal. What it keeps: the usage events with their random visitor number (FT-D1 c), the last good prices with 30 days of points, and the backups a visitor chose to save. Rate limits use a hashed address that expires in minutes and is never logged.
- c) The one exception to "nothing personal" is the backup: the visitor's own snapshot, encrypted at rest, up to 25 MB, under an account that is an HMAC of the email (no password; the email is used to send the code and is not kept). The visitor can download or delete any snapshot, or the account (FT-D2).
- d) Only `https://fnx.tools` may read an answer. The app's client sends no cookies and no identifier; with the base address unset (`SERVER_BASE`) it answers from fixtures and calls nothing.
- e) The server is a draft for the owner's review until deployed; the app works with it down (FT-T1 b).

*hard · test: `php server/tests/run.php`; `app/src/platform/server/server.test.ts` (fixtures against the contract)*

### FT-S2. The browser extension is thin
`extension/` is a Manifest V3 extension for Chrome, Edge and Firefox. Its new tab opens `https://fnx.tools/`; it reads the visitor's bookmarks for a favorites strip when the visitor allows it. The messages are fixed in `contracts/extension.md`; the page's side is `app/src/platform/extension/`.
- a) It holds no app code, runs no remote code, makes no network request, keeps no storage and has no analytics.
- b) `bookmarks` is an optional permission, asked only from a click in the extension's own window. Nothing is written to the visitor's bookmarks.
- c) It answers only messages from the page's own window on `https://fnx.tools` with the contract's `source` and `version`; any other message gets no answer.
- d) The app works without it: a bookmark strip then shows the install notice and every other part is unchanged.

*hard · test: `app/tests/extension.test.ts`, `app/src/platform/extension/extension.test.ts`*

## FT-N. Network

### FT-N1. No outside code, fonts or images
Every script, font, style and image the page uses is served from our own site. Outside addresses are for data only (FT-C5), never for code or looks.
- a) Exception: the icons of sites a visitor adds to a favorites strip load from those sites. Nothing else is loaded from outside; the icons of the built-in sites and search engines are fetched once by a script and served from our own site.

*hard · test: the build check (no outside address in `index.html` or the built CSS)*

### FT-N2. Bandwidth is what counts
What the page downloads when it opens is the size that matters; disk space is not. Work not needed on opening (another language, a card not shown, a feature's engine) loads when it is used.
- a) Styles load when picked: only the CSS of the visitor's style is fetched, never the others, and the page opens in the stored style (the default, soft, when none is stored).

*standard · no test (measured in the review)*

## FT-W. Words and display

### FT-W1. English and Arabic are both required
Every visible word exists in English and Arabic (Fenix `app-rules.md` W3). Other languages may be added and may be partial. Arabic is written by meaning, by a person, never word by word.

*hard · test: Fenix `checkMissingKeys` with languages `en`, `ar`*

### FT-W2. Large text is for display
`Text` sizes `2xl` and up are for display, such as the clock or a big number. A title or heading uses `PageTitle` or `SectionHeading`, so it is a real heading.

*standard · no test*

### FT-W3. Dates and digits
Time is 24-hour by default. AM/PM is the visitor's choice, offered on the clock card's digital and ring faces only. Digits are Western in both languages. Hijri dates come from the browser's own Islamic calendar through Fenix's date formatting (Fenix `app-rules.md` W2).

*standard · test: the clock card's tests*

### FT-W4. Languages are files
A language is a file, `app/src/words/<code>.json`, found at build time like cards (FT-C2); adding one changes no code. The file names itself with `language.name` and `language.direction`, and the page's direction follows it. Guide: `docs/translating.md`.
- a) English and Arabic stay complete (FT-W1). Any other language may be partial: a missing key, in the app's words and in each card's `words/<code>.json`, shows in English key by key; a key English lacks shows as the key.
- b) The page opens loading English and the visitor's language only; every other language loads when picked (FT-N2).
- c) `Language` is a language code, not a fixed list; records of words by language are read through `inLanguage`, which falls back to English.

*hard · test: `app/src/platform/language/language.test.ts`, Fenix `checkMissingKeys` for `en` and `ar`*

## FT-L. Looks

### FT-L1. The scene is our own layer
A scene (one kind of background, chosen in the background dialog) is our own full-page layer, drawn behind the page where Fenix draws its background; Fenix's own background stays off. Fenix 0.42.6 takes only its own background ids, drawn by CSS or a canvas, so a React scene that reads the clock and the visitor's choice cannot be a Fenix background (an override in this one place, U3).
- a) A scene's own colours (for example the sky by the hour) are kept in one file per scene as numbers turned into colours in code, with a comment naming this exemption to Fenix B1. The colour check does not see them.
- b) Open for Tammam (U3): ask Fenix for app-defined backgrounds that can hold a React scene, or keep this override; and whether the colour exemption should be visible to the check (one exemption entry per colour) instead of a comment.

*standard · no test (the colour check cannot see the tables; reviewed by hand)*

### FT-L2. Backgrounds
The background dialog lists the background engines (FT-L3): the visitor picks one, sees its live preview and sets its options. Our fixed backgrounds always stay in the list next to the visitor's own.
- a) A picture or video from a web address is kept as its address. A file picked from the disk is kept as the file itself in the device store's file area (IndexedDB), never as a path: browsers do not give a page a file's path. Clearing the site's data removes it, and the dialog says so.
- b) Each scene keeps its author's credit and license: a "Scene by ..." link in the dialog, and the credit and the license file in the scene's folder and README.
- c) A folder of pictures (slideshow, mosaic) is kept in one of two ways: remembered, when the browser has the File System Access API (the page keeps a handle and reads the folder again each time), or copied, resized to at most 2560 px into the file area. The stored value keeps the folder's id, name and count, never the handle or the pictures.

*standard · test: the background and store tests (`src/looks/background`, `src/platform/store`)*

### FT-L3. Background engines
Each background is an engine: a folder `app/src/looks/background/engines/<id>/` with `engine.tsx` and its own words. It is made with `defineBackgroundEngine` and gives `order`, `read`, `isEmpty`, `Settings`, `Render`, `Preview` and `usesColourMode`. The app finds engines by itself; no file lists them, and adding one never edits a file outside its folder (as FT-C2).
- a) `look.background` keeps every engine's own settings under its own version, so switching engines loses nothing.
- b) An engine with nothing to show (`isEmpty`: no picture, no video, no folder) falls back to the day-night sky; an engine that no longer exists reads as the day-night sky.
- c) Details of the contract are in `app/src/looks/background/README.md`.

*hard · test: the background tests (`src/looks/background`)*

### FT-L4. Colour mode
Dark and light mode is one of three: follow system (the default), follow a schedule the visitor sets, or manual. Only engines with `usesColourMode` (pictures) follow it; scenes and videos ignore it.

*standard · test: the mode tests (`src/looks/mode`)*

### FT-L5. Grid density
The page is a grid of squares (Fenix AnchorGrid): a bigger screen holds more squares, never bigger ones. The squares sit tight by default, 4 px apart, and are 52 px wide (13 Fenix spacing steps; was 64 px). The visitor changes both in Settings, Layout: the space between squares from 0 to 24 px and the square size from 40 to 80 px, with a live preview and a Reset. Both are one setting in the device store (`grid.density`, versioned). Saved homes are in cells, so a change moves only pixels, never a card's place. Whoever wants more room leaves a square empty. The grid takes the gap through its `gap` prop (never a `--card-grid-gap` set on a parent, which the grid's own rule overrides). On a narrow screen the square shrinks, still square, so a phone keeps 6 columns.

*standard · test: the density tests (`src/features/settings/density.test.tsx`, `src/features/home/home.test.tsx`)*

## FT-U. Interface

### FT-U1. UI comes from Fenix only
Every piece of UI is a Fenix part; the plan's "UI parts" table says which part each piece uses. The app sets layout only (Fenix U2).
- a) A missing part is asked of Fenix, or goes to Tammam (U3); it is never hand-built in the app, and a Fenix part is never restyled.
- b) The only drawn parts are the clock faces (the analog faces and the ring), the weather card's sky (`src/cards/weather/WeatherSky.tsx`) and the prayer card's skies, one per prayer in its 6x2 (`src/cards/prayer-times/PrayerScene.tsx`), because Fenix has none of them. The faces are SVG drawn by the clock card from brand roles (B1); the skies are drawn in SVG from theme tokens, decorative and hidden from screen readers, and stay still under reduced motion and in previews. The prayer skies take the weather sky's colours from `src/platform/sky/` and draw no fill under the Transparent and Colour surfaces. Each card's README records this. The day-night background's scenes (`src/looks/sky/scenes/`, eight of them) are drawn too, because Fenix has no scene backgrounds: SVG in their own colours under the FT-L1 exemption (all in `src/looks/sky/skyColours.ts`), decorative and hidden from screen readers, with no animation under reduced motion and in previews; `src/looks/sky/README.md` records this.

*standard · no test (reviewed by hand; the colour check covers the faces' colours)*

### FT-U2. The homepage has its own right-click menu
The homepage replaces the browser's right-click menu with its own, to cut distractions: one Fenix ContextMenu over the page (`src/features/context-menu/`), wired once in `HomePage.tsx`.
- a) What it opens on: anywhere on the page. Links (the site links in strips, search results, the footer) open it with Open in new tab and Copy link first. Empty space shows the page's rows; a widget shows Options…, its own rows (b), Background style, Duplicate (only where copies are allowed) and Remove, which offers Undo (FT-C9).
- b) A card adds its own rows with the optional `menu` of its spec (`src/platform/cards/types.ts`); the page puts them between the common rows. A card never draws a menu itself, and what a row does that only the card can do (Refresh, Reload, Test reminder) goes through a card command (`useCardCommand`), never through the card's internals. Rows that open the card's settings call `openOptions`. Words for the rows go in the card's words files, in English and Arabic (FT-W1).
- c) The browser's own menu stays for text fields, textareas and editable text; while text is selected; for Shift + right click; and for anything drawn outside the page (a sheet or a dialog), so copy, paste and spelling keep working.
- d) The ContextMenu key and Shift + F10 open the menu at the focused element, and a long press opens it on touch (Fenix does both); dragging in edit mode is not affected.
- e) The menu is a shortcut: every row is also reachable from the page, the settings or the card's options (Fenix's ContextMenu rule).

*standard · test: `src/features/context-menu/contextMenu.test.tsx` and `cardMenus.test.ts`*

## FT-D. The visitor's data

### FT-D1. Usage counting is on, and never identifies a visitor
We count how the tools and the homepage are used, to know the use and not the person (owner, 2026-12-22).
- a) Counting is on without asking. A switch in Settings turns it off at once and discards anything unsent, and a line beside it says what is counted.
- b) What is counted: a tool opened and from where (tools card, tools dialog, search), a widget added or removed, the homepage opened (normal, extension, set as homepage), the extension installed, the interface language. Only ids from our own lists; never text the visitor typed, an address they saved or a name they gave.
- c) A random visitor number, made on the device, tells one browser from another, so new and returning visitors can be counted (owner, 2026-12-23). It says nothing about who the person is, and is never joined to an address, a name, an email or a backup. No cookie; the events are stored without the visitor's address; the number never goes into an export or a backup, and the off switch deletes it. Counts are never sold or shared.
- d) Do Not Track and Global Privacy Control do not switch it off: they are about following a person across sites and selling their data, and this does neither.

*hard · test: `app/src/platform/usage/usage.test.ts`, `app/src/features/privacy/privacy.test.tsx`*

### FT-D2. Backups are a snapshot the visitor controls
Settings can export every setting as one file and import it back (`app/src/features/backup/`, `app/src/platform/store/snapshot.ts`), and can save the same snapshot to our server.
- a) The file holds every stored value with its version. Files are included only if the visitor asks; private items (the usage tally and reports) only if the visitor asks; the sign-in token never (`NEVER_EXPORTED_KEYS`). A remembered folder cannot be exported, and the export says so.
- b) Import shows what will change, asks for confirmation, then restores each value through its version rules; a bad file changes nothing.
- c) The cloud copy is a snapshot, never a sync: an emailed 6-digit code, no password, up to 25 MB (`BACKUP_LIMIT`, checked before any request). Deleting a copy or the account asks first.

*hard · test: `app/src/platform/store/snapshot.test.ts`, `app/src/features/backup/backup.test.tsx` and `cloud.test.tsx`*

### FT-D3. The saved copy
The app saves itself so the page opens with no connection after one visit (`app/src/platform/updates/`, `app/scripts/build-sw.mjs`).
- a) The service worker is generated at build time from the built files, with no dependency. It saves the app's own files only; our server's answers, other addresses and non-GET requests are never touched or saved. It holds no outside address.
- b) Only what is needed to open is saved when the copy installs; the rest (another style, an engine, a card's parts) is saved the first time it is used (FT-N2).
- c) A new version never takes over by itself: the page checks on opening and every 6 hours and shows Fenix's update prompt; the visitor reloads.

*standard · test: `app/src/platform/updates/sw.test.ts` and `updates.test.tsx`; the offline open is checked in the browser review*

## FT-P. Prayer times

### FT-P1. The two Iraqi methods
Besides the library's methods, the Prayer times card offers two Iraqi ones, both computed on the device (FT-C4) with the "adhan" library.
- a) Iraq, Shia Endowment (Jafari): the Jafari parameters (Fajr 16°, Isha 14°, Maghrib at 4°). Source: AlAdhan's method 0 (Leva Institute, Qum), against which its times are identical for Fajr, sunrise, Dhuhr, Maghrib and Isha on the dates checked; no table of the Shia Endowment was reachable.
- b) Iraq, Sunni Endowment: parameters fitted to the Endowment's own published times (its prayer-times service, Baghdad, 14 dates in 2026), within 1 minute on every value read. The Endowment publishes no angles, so they are a fit, not its method.
- c) Each method's sources, dates read and the comparison are recorded in the card's README (`app/src/cards/prayer-times/README.md`).

*standard · test: the Prayer times card's tests (known times for Baghdad)*
