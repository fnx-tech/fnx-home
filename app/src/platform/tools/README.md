# tools

The tools list and the visitor's favourite tools. Cards read tools only through this folder (FT-C4).

- `tools.ts`: `Tool`, `ToolCategory`, `TOOL_CATEGORIES`, `listTools()`, `usedCategories()` and `matchTools()` (search). The list is `tools.fixture.json`, a copy of fnx-tools' `dist/tools.json`, until the live list is wired. Tool icons are files of ours under `/tool-icons/` (`npm run sync:tool-icons`).
- `config.ts`: `TOOLS_SITE`, the address of the site the tools are served from (`https://local.fnx.tools`); `VITE_TOOLS_SITE` in `.env.development.local` (not in the repo) points the dev page at a test site, and `.env.test` empties it. `listTools()` gives each tool its full address (`toolAddress()`): the site plus the tool's path.
- `favorites.ts`: `FAVORITES_KEY` (`tools.favorites`, version 1), `resolveFavorites()` and `chosenFavorites()`; the set is never empty.
- `recommended.ts`: `RECOMMENDED_TOOL_IDS` and `recommendedToolIds()`, the starting set when the visitor skips the first-visit step.
- `useToolFavorites.ts`: the favourites, live, through the device store.
- Test: `tools.test.ts`.
