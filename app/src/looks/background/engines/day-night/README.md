# day-night

The background engine whose sky follows the hours of the visitor's day. It holds one setting, `{ scene }`, a sky id from `src/looks/sky/skyIds.ts`; anything else reads as the default, `astrolabe`.

## Scenes

The drawings live in `src/looks/sky/` (see its README); this engine picks one and shows it.

| id | English | Arabic | Idea |
|---|---|---|---|
| `garden` | Garden | الحديقة | Paper-cut hills, date palms and a lote tree, birds by day and an owl at night. |
| `astrolabe` | Astrolabe | الإسطرلاب | A line-drawn brass ring on a paper sky, the sun or moon riding it. |
| `tigris` | Tigris | دجلة | The sun or moon over the river and a palm grove. |
| `bauhaus` | Bauhaus | باوهاوس | A poster of flat shapes; the sun turns from red to saffron as it climbs. |
| `ukiyo` | Misty mountains | جبال الضباب | A woodblock print: a snowy peak, ranges fading into bands of mist. |
| `dunes` | Dunes | الكثبان | Shaded dunes, a caravan, and a big moon in its real phase at night. |
| `city` | City lights | أضواء المدينة | Towers whose windows light one by one at dusk and go dark after midnight. |
| `aurora` | Aurora | الشفق القطبي | Soft veils of light, northern lights at night and pastel washes by day. |

Every scene follows the real time: the sun from sunrise to sunset and the moon through the night, worked out on the device from the time zone (no location, no network), with night, dawn, day and dusk colours of its own. Motion is SVG animation of transform and opacity only, slow, none at all under reduced motion, and paused while the tab is hidden; previews never move.

## Settings, Render, Preview

- `Settings`: a tile per scene, each drawn at the time on the time-of-day slider (today's date); a click picks it.
- `Render`: `SkyBackground`, the live full-page sky.
- `Preview`: `SkyPreview` at the current time, still.

Names are in `words/en.json` and `words/ar.json` as `scene.<id>`.

## Adding a scene

Draw it in `src/looks/sky/scenes/` from `SceneProps`, mark its sun and moon with `data-sky-part="sun"` and `"moon"`, put every colour in `skyColours.ts` (its own `*_FRAMES` and `*_INK`), add the id to `SKY_IDS`, a row to `SCENES` in `SkyScene.tsx` and to `FRAMES` in `skyState.ts`, and its names here.

## Mockup

`mockups/sky.html?scene=<id>&at=<iso time>&tz=<zone>` draws one scene full page, still, at that moment, with two sample cards on top.

Tests: `scenes.test.tsx` here (the later five at four times of day, still under reduced motion, names in both languages) and `src/looks/sky/sky.test.tsx`.
