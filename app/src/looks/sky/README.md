# sky

The live sky behind the homepage (FT-L1): eight skies, the sun or moon on its arc by the real time. The first three have birds by day and owls at night; the later five have their own life (see Drawings).

## Use

- `SkyBackground` (`sky`, optional `timeZone`): the full-page layer, fixed behind everything (`z-[-1]`, no pointer). The page places it once beside its content; an opaque background on the page's own wrappers hides it.
- `useSkyChoice({ store? })`: `{ sky, setSky }`, the visitor's pick kept in the device store under `sky`, version 1, as a plain id. Nothing saved, or a value that is not a sky, reads as the default, `astrolabe` (the owner's pick).
- `SKY_IDS`: `garden`, `astrolabe`, `tigris`, `bauhaus`, `ukiyo`, `dunes`, `city`, `aurora`, for the picker. The sky draws no words; the picker's names come from the app's words.
- `SkyPreview` (`sky`, `date`, optional `timeZone`, `className`): the same drawing for a given time, still, filling its box (the Weather card). No state, no clock.
- `skyStateAt(date, timeZone, sky)` and `sunTimes(date, timeZone)`: the time logic, for anything else that needs day or night.

## Why a layer and not a Fenix background

Fenix backgrounds cannot hold this sky, so it is not registered with `registerFenixLook`:
- A Fenix background is a CSS file or a canvas runner (`registerFenixBackgroundCanvas`: `start(canvas, id)`), drawn by `FenixBackgroundCanvas` inside `FenixAppProvider`. The sky is a React SVG scene that reads the visitor's choice, the clock and Fenix's motion setting.
- The ids are a closed list (`FenixBackgroundId`), so `registerFenixLook({ kind: "background", id: "sky" })` and `FenixAppProvider background="sky"` do not type-check without a type escape (T4).

So the page keeps Fenix's background at `none`, and the sky sits where Fenix's canvas would: fixed, behind, aria-hidden. Nothing is registered, so the looks check needs no `appLooks` entry.

## Time

- Sunrise and sunset are worked out on the device from the time zone, with no location and no network (plan C5), in `solar.ts`. The zone name gives approximate coordinates from a table of about forty zones (Iraq and its neighbours, then the zones most used worldwide). Any other zone falls back to a longitude from its UTC offset (15 degrees per hour) and latitude 30 degrees north. The sun itself uses the NOAA low-precision formulas.
- The sun rides its arc from sunrise to sunset, the moon from sunset to the next sunrise; noon by the sun is the top of the arc, and so is the middle of the night for the moon. Phases: night, dawn (up to 1.5 hours after sunrise), day, dusk (from an hour before sunset to 1.3 hours after).
- The colours are keyed to one reference day (Baghdad, mid-October, sunrise 6.1 and sunset 17.7); the real hour is placed on it by its share of the real day or night, so dawn colours come at the real dawn in every season.
- `darkness` (0 in full day, 1 in full night) eases from an hour before sunrise to an hour after, and from half an hour before sunset to 1.3 hours after; the later scenes shade their land, light windows and fade stars by it.
- `moonPhase` is the moon's age as a share of the lunar month (0 new, 0.5 full), the same reckoning as the Weather card; the later scenes draw the moon in its real phase, lit on the right while waxing.
- The clock ticks once a minute and stops while the tab is hidden.

## Motion

Animations are SVG animations of transform and opacity only (B2a): drifting clouds and birds, twinkling stars, shimmer on the river, an owl's blink, swaying leaves. When the system or Fenix asks for less motion (`useStillMotion`) none is rendered at all; while the tab is hidden the svg pauses them. `SkyPreview` never animates.

## Colours (exemption)

The sky's colours are its own, not brand roles: a recorded exemption to Fenix B1, approved by the owner (FT-L1). They all live in `skyColours.ts`, as OKLCH numbers turned into CSS by `oklchOf`; no other file here holds a colour.

## Drawings

Simple 2D vectors, redrawn from the approved mockups (`docs/mockups/sky-*.js`, not copied as code): `scenes/GardenScene.tsx`, `scenes/AstrolabeScene.tsx`, `scenes/TigrisScene.tsx`. Five more, drawn in code for the day-night engine:
- `scenes/BauhausScene.tsx`: a poster of flat shapes on one line; a plain sun in a turning ring of marks, red low and saffron high; at night crosses for stars, the moon in a drawn circle and a lit lamp.
- `scenes/UkiyoScene.tsx`: a woodblock print of a snow-capped peak and ranges fading into the mist below their ridges, swaying bands of mist, a pine, a flat vermilion sun.
- `scenes/DunesScene.tsx`: ridges of sand with shaded lee faces, a caravan on the far ridge, a wide sun, and at night a big moon over many stars, the sand turning cool.
- `scenes/CityScene.tsx`: two rows of towers, a mosque and a mast with a red beacon; the windows light one by one from dusk, many go dark after midnight, a few switch on and off.
- `scenes/AuroraScene.tsx`: soft veils of light over snowy hills; green, teal and violet at night, pale peach, mint and lilac by day, their hues turning a little with the hour.
`scenes/sceneParts.ts` holds what they share: the arc, a seeded star field and the moon's lit shape. `SkyScene.tsx` holds the shared svg and the sky gradient and picks the scene from a table. Ids inside an svg are unique per drawing, so a card's small sky and the page's sky can share a page. Nothing is loaded from outside (FT-N1): no fonts, images or scripts; the astrolabe's hour numbers use the page's font.

Tests: `sky.test.tsx`.
