# home

The page itself.

- `HomePage.tsx`: the header, the grid of cards (Fenix AnchorGrid) with the density setting (FT-L5), the settings sheet, the widget gallery, the options sheet, the right-click menu and the one-time parts (welcome, homepage offer, usage question, update prompt). Shared files are wired here (rules, Task 22).
- `defaultLayout.ts`: the starting layout, `LAYOUT_KEY` (`grid.homes`) and `GRID_VERSION`; saved homes are in cells.
- Tests: `home.test.tsx`, `undo.test.tsx`, `thirdLanguage.test.tsx`.
