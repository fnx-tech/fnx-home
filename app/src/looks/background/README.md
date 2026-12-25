# background

The page background and the dialog that picks it. A background is drawn by an **engine**; adding an engine is adding a folder.

## Engines

Each engine is a folder `engines/<id>/` with `engine.tsx` exporting `engine = defineBackgroundEngine({...})` and its own words in `words/en.json` and `words/ar.json`:

- `id` (the folder's name), `nameKey`, `descriptionKey` (keys in its own words);
- `order`: its place in the registry and the dialog's list, lowest first (static 10, day-night 20, video 30, slideshow 40, mosaic 50);
- `outside?`: the outside addresses it contacts, each `{ address, reason, when }` like a card's (FT-C5; the video engine's is motionbgs.com); the contract test checks them;
- `version`, `defaults` (its settings value), `upgrade?` (from an older version of its settings);
- `read?(value)`: checks the stored settings after `upgrade`; undefined means its defaults;
- `isEmpty?(value)`: true when there is nothing to show (no picture, no video, no folder); `PageBackground` then draws the day-night engine's defaults instead of a plain page;
- `Settings` and `Preview` are `React.lazy` components (`lazy(() => import('./Settings')...)` in `engine.tsx`): they load when the dialog or the settings section draws them, so the page opens without them; the dialog wraps them in `Suspense`. Keep what `Render` and `isEmpty` need in files they do not share with `Settings` or `Preview` (`staticValue.ts`, `videoValue.ts`, `Shown.tsx`...).
- `Settings` `{ value, onChange(next), t, language }`, drawn in the dialog; `onChange` saves at once and returns false when the value could not be kept;
- `Render` `{ value, isDark, reducedMotion }`, the full-page layer: fixed, inset 0, below every sibling, never taking a pointer (`BackgroundLayer`);
- `Preview` `{ value, isDark }`, filling its box: small in the engine list, large in the dialog;
- `usesColourMode`: true when it has light and dark variants; the dialog then previews both side by side.

An engine that knows its own tone calls `useDeclareTone(tone)` in its Render (see below); any other engine is measured.

`backgroundEngines.ts` finds them with `import.meta.glob` over `engines/*/engine.tsx`; no file lists engines. A folder whose `engine.id` is not its name is left out. The list is by `order`.

The engines here: `static` (the visitor's pictures, each a light and an optional dark one, by address or a file in the file area), `video` (our picks from motionbgs.com, played from their site, or the visitor's videos, files in the file area; on or off, no light and dark; still with reduced motion; see `engines/video/README.md`) and `day-night` (eight sky scenes, which follow the hours of the day; see `engines/day-night/README.md`). Each keeps a list and the one shown; Remove deletes that item's files, switching never does.


## The tone it publishes

`PageBackground` publishes the background's tone, `dark` or `light`, with the colour mode (`publishBackdrop` in `src/platform/cards/useBackdrop.tsx`), so text drawn straight on the background stays readable (FT-C7 d). `useSampledTone.ts` holds how it is found:

- Declared: an engine that knows it says it with `useDeclareTone(tone)` from its Render, and that wins. The day-night engine declares it from the sky's phase: light by day, dark from dusk to dawn, the same line the automatic theme draws (`useSkyTheme`).
- Measured: otherwise `PageBackground` measures what the engine draws inside its layer: each picture once it has loaded (by address, measured once), a video's frame once it is ready, and plain colour fills (the mosaic's tiles). Each counts by its inline opacity, so a slideshow's crossfade target counts and the picture leaving does not. It is drawn into a 16 x 16 canvas and averaged as relative luminance; below 0.179 is dark.
- A picture from another site that does not allow reading it is asked for again with CORS; when that fails too, and for the listed motionbgs.com videos (their site sends no CORS header), the tone is unknown and the text gets the halo.
- Measuring runs when a picture or video loads, and when the layer's pictures, addresses or opacities change; nothing runs on a timer.

## What is stored

`look.background`, version 3: `{ engine, settings }`. `settings[id]` is `{ version, value }`, each engine's own settings under its own version, so switching engines loses nothing. `useBackground()` returns `{ engineId, setEngine, settingsOf(id), setSettings(id, value) }`; `settingsOf` gives the saved value, upgraded through the engine's `upgrade`, or its defaults.

- Version 2 was a library `{ current, pictures, videos }`. The upgrade gives the pictures to `static`, the videos to `video` and the scene to `day-night`; `current` picks the engine in use and the item each shows.
- Version 1 was one choice; it becomes a library first. The old `sky` key still carries over when nothing is saved.
- An engine that is gone reads as `day-night`.

## The dialog

A compact header (the title only). The engine list sits at the start third, each with its Preview and name (a sideways strip above on a phone); the one in use carries "In use". The other two thirds show the clicked engine: its large live preview, its name and description with "Use this", then its Settings. Tiles are Fenix `Card`s made clickable by `TouchEnabledCard` (`ChoiceTile`), because a `Button` would size the drawn preview as an icon.

## Mosaic

Settings version 2. `size` is the tile height in pixels (80 to 480, step 10; default 120, which is today's 160 px wide 4:3 tile), shown as "about N across" the screen. Version 1 saved the tile width; `upgradeMosaic` turns it into a height through the saved ratio and clamps it to the slider. `ratio` offers 1:1, 3:4, 4:3, 2:3, 3:2, 16:9, 9:16 and 21:9 (default 4:3). `tileGrid` always gives at least one column and one row (a bad size falls back to 80 px, a bad screen to 1 px) and enlarges tiles to stay under 400; `assignTiles` keeps every picture at most once and fills the rest with pastel colours. Gap fills follow the colour mode (`isDark`): light pastels (lightness 84 to 92%) by day, muted dark ones (22 to 32%, gentler saturation) by night; a tile keeps its hue and fades between the two.

Without a folder the mosaic tiles the page with the 24 sample photos in `public/mosaic-samples/` (`samples.ts`; their photographers and Unsplash pages are in `credits.json`, shown in Settings under "Photo credits" with a note, only while no folder is chosen). It is therefore never empty: it has no `isEmpty`, and the day-night fallback does not apply. A chosen folder never shows samples, even while its pictures are not available. The photos are same-origin, so the tone is measured as for any picture. The service worker lists them but saves them only the first time they are fetched, so a visitor who never uses the samples never downloads them.
