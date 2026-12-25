# tools card

Card id `tools`: one widget with two shapes. It is free-size (`freeResize` 4x1 to 20x6, `sizes` empty, starts 12x1). One row tall it is a **strip** of buttons; from two rows it is a **grid** of tiles (`shapeOf` in `options.ts`). Contacts no outside address.

## What it shows

The `show` option (options version 1; `upgradeOptions` reads anything older or broken as the defaults):

- `categories` (the default): the tool categories that have tools (`usedCategories`), each with its own icon (`CATEGORY_ICONS` in `icons.ts`: Students a graduation cap, Documents a file, Images an image, Developers code, Security a shield, Diagrams a workflow, Everyday sparkles, Device tests a monitor, Privacy an eye). A category opens the tools dialog filtered to it. The categories holding a starred tool (`tools.favorites`, the device-wide stars from the welcome flow) come first.
- `favorites` ("My tools"): the tools the visitor chose, in their order, each a link to the tool. Their ids are kept in the options (`favorites`, in order; ids of tools that are gone stay stored and are skipped). A widget whose visitor never changed the list starts from the device's stars (`startFromStars`); the first tick, removal or reorder stores `chosen: true`, after which an empty list stays empty. With none chosen it says so and offers "Choose tools…", which opens the options sheet (a card cannot write its own options from its face).

Both shapes end with "All tools n" (no icon), which opens the dialog on every tool.

## The two shapes

- **"All tools" count**: a pill in the button's own foreground (`bg-primary-foreground`, primary text), not a `Badge`, whose tone text is dark grey on a dark button in Brutalism. **Grid tile names** stay whole: a tile under 68 px tall that cannot hold a two-line name and the count drops the count (`tileLayout`, `dense`: 2 px of padding instead of 6) before it cuts the name.
- **Strip** (`ToolButton.tsx`): the "Tools" label, then Fenix `Button`s (default variant on every surface: fill, edge, shadow, corners and focus ring from the style; only layout is set on them), a 24 px tile in a 36 px button, as much padding before the tile as above it, 8 px to the label, 12 px after; logical, so it mirrors in Arabic. `useStripFit` (`useStripFit.ts`) draws every button, measures them in the real layout before paint and keeps the most that fit with "All tools" last (`stripFit`, `fit.ts`); it measures again when the strip or a button changes size and when the web fonts finish loading, and while an item still wraps below the lines that fit it drops one more. Before it is measured and where there is no layout (jsdom) it estimates at 64 px a cell.
- **Grid**: tiles with the icon on a primary tile, the name and the tool count (a chosen tool shows its category instead). `useGridFit` measures the area and `gridFit` (`fit.ts`) fits as many columns and rows of the smallest tile (120 x 76 px) as it holds; when not all fit, "All tools" takes the last place. When they all fit, it picks the column count whose rows fill the whole height with tiles nearest 1.6 wide to 1 tall, an empty place in the last row counting against it (one row tall, every tile side by side). The rows share out the full height. `tileScale` sizes a stacked tile's content by the tile: 24 px icon and body-size name (regular), 32 px icon from 120 px tall (tall), 40 px icon, a larger name and more padding from 140 px tall and 200 px wide (roomy).

## The dialogs

- **Tools dialog** (`ToolsDialog.tsx`, Fenix `Dialog` `lg`): a thin dialog holding the title and count around `ToolsBrowser` (`ToolsBrowser.tsx`), which knows nothing of dialogs: it takes `start` (category), `focusSearch`, `heading` and `className` (default fills its container, the list scrolling inside; the dialog passes `contents`). The browser has a search (`matchTools`: name or summary, either language, name matches first) and a category filter (`ToggleGroup`, opened on the clicked category). Each row is a Fenix `Item` that is the tool's link: its icon, name, one-line summary in the page language and, when not filtered to one category, its category as a `Badge`. Without a search the list is in category order, starred tools first in each, then by name. No match shows Fenix `Empty`.
- **Chooser** (`ChooserDialog.tsx`, opened by "Choose tools…" in the options): every tool with a `Checkbox`, grouped by category (`FieldSet`), with a search. A tick is kept at once: a ticked tool joins the end of the order, an unticked one leaves it. The footer counts the chosen tools.
- **Options part** (`OptionsPart.tsx`): the `show` toggle and, under "My tools", the chosen tools in a Fenix `SortableList` (drag or keyboard to reorder, a remove button each) and "Choose tools…".

Icons: fnx-tools keeps an icon per tool (`tools/<id>/icon.svg|png`, `icon` in `tool.json`). `npm run sync:tool-icons` copies them to `public/tool-icons/<id>.<ext>` (our own files, nothing loaded from outside) and records `icon` on each tool in `tools.fixture.json`. `IconTile` draws a tool's own icon on a light tile (a square with the style's card corner, `rounded-cards-sm` at 32 px and `rounded-cards-xs` below, so a square icon is not clipped) in the strip, grid, dialog, chooser and options list, and the category's icon (`toolIcon`) for a tool with none or while/if its file fails to load.

## Its own design and the surfaces

`face: 'none'`: Default is the card's own shelf (`shelfClass` in `ToolsView.tsx`), not a Fenix Card, but it wears the card's look through Fenix classes (`rounded-tilt-cards-xl`, `border-cards`, `border-cards-line`, `bg-cards-surface`, `shadow-surface`, `backdrop-cards`), so every style re-skins it, strip and grid alike. A primary disc with a wrench (`lucide-react` `Wrench`) leads the "Tools" label.

- Solid: no shape, fill or edge of its own; the platform's Card is the frame.
- Transparent: the same shape with no fill, edge or shadow; the wrench loses its disc and takes the text colour.
- Colour: the same shelf filled with `surfaceColor` (B1 a2, FT-C7 b), edge and shadow kept.

## Tests

`tools.test.tsx`: the shape by size, the fit (`stripFit`, `gridFit`), the order round trip of the chosen tools, the chooser's checkboxes and search, the dialog's search and filter, Arabic names, and each surface (`data-part="shelf"`).
