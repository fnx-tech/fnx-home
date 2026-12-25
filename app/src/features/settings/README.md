# settings

`SettingsSheet`: the settings panel, a side sheet on a laptop and a bottom sheet on a phone. It draws the sections in this order, each under a heading and a separator: Language, Background, Style, Brand colours, Dark and light, Layout. Each section is built elsewhere and handed in, so the sheet imports none of them.

## Layout

`LayoutSettings` has two Fenix sliders and a Reset:

- Space between squares: 0 to 24 px, in 1 px steps (default 4).
- Square size: 40 to 80 px, in 4 px steps (default 52, which is 13 Fenix spacing steps; it was 64).
- Reset removes the saved value, so the defaults return. It is disabled while both are at their defaults.

Both numbers are one stored setting, `grid.density` (`{ gap, size }`, version 1), read and written by `useGridDensity`. A stored value out of range, or not an object, reads as the defaults. The page re-reads it, so it follows the sliders as they move.

`gridSteps` (`gridDensity.ts`) turns the px into the two numbers Fenix `AnchorGrid` takes, `gap` and `cellSize`, both in spacing steps (4 px each at 100% density). On a narrow screen it shrinks the square, still square, so a phone keeps 6 columns, never under 32 px. Saved homes are in cells, so a change moves only pixels.

Tests: `settings.test.tsx` (the sheet), `density.test.tsx` (defaults, ranges, the slider round trip, Reset); `features/home/home.test.tsx` checks the grid receives the values.
