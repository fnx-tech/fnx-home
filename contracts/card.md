# The card folder contract

A card is one folder, `app/src/cards/<id>/`. The app finds it by itself at build time (FT-C2): adding the folder adds the card, deleting it removes the card, and no other file changes. The rules behind this are FT-C1 to FT-C11 and FT-U2 (the right-click menu) in `docs/architecture/fnx-home-rules.md`.

## What the folder holds

- `card.tsx`: the definition, `export const card = defineCard({...})` (from `app/src/platform/cards/types.ts`).
- Its parts: one component per size where the sizes differ (FT-C3), each in its own file.
- `words/en.json` and `words/ar.json`: flat JSON, key to text, the same keys in both. Keys are lowercase, `card.<id>.<what>`. Arabic is written by meaning (FT-W1).
- Its tests and a `README.md`.

## The definition

- `id`: the folder name, kebab-case (`clock`).
- `nameKey`: the key of the card's name in its words files.
- `sizes`: the boxes it offers, in grid cells `{ w, h }`; one to three; none wider than 20 columns (the widest grid). May be empty when `freeResize` is given.
- `maxSizes` (optional): a larger limit than three for `sizes`. Only Weather uses it, to offer four (FT-C3 e); a card that has not been given this exception by the owner does not set it.
- `startSize`: one of `sizes`; the size the card takes when first placed. With no `sizes`, a size inside `freeResize`.
- `freeResize` (optional): `{ minW, maxW, minH, maxH }` in whole cells. It may add `ratios`, a list of `{ w, h }` shapes the card is locked to while resizing (the clock: 1:1, 1:2 and 2:1). The visitor resizes the card anywhere between them (an exception to FT-C3). It may also be a function `(options) => bounds` when the bounds depend on the options (the Time gap card's width follows its cities). The platform calls it with the options of each card or copy; the engine clamps the saved size into the new bounds. The contract check calls it with the defaults, so it must return valid bounds for them and never throw.
- `outside`: every outside address the card contacts, each with `address`, `reason` and `when` it is contacted (FT-C5). An empty list when it contacts none.
- `options` (optional): what the card lets the visitor set.
  - `version`: a number, raised when the shape changes; `upgrade(old, fromVersion)` (optional) carries older saved options over, otherwise they are dropped.
  - `defaults`: the value used when nothing is stored. Any object; a plain interface fits.
  - `Part` (optional): a React component drawn in the options sheet under the surface choice. It gets `value`, `onChange(next)`, `t`, `language`, `locked` and `openKeys`. When `locked` is true the Part shows the values and lets nothing change except the keys in `openKeys`; the platform also drops any other key a locked copy tries to save.
- `copies` (optional): the card allows copies (Duplicate in the options sheet).
  - `builtIn` (optional): copies that ship with the card, each `{ id, options, locked: true, nameKey? }`. The id is the card id, a dash and a kebab-case name that is not a number (`favorites-ai`). `nameKey` is the copy's name in the card's words (the card's own name when left out). When `builtIn` is listed, the card itself is not shown: only its copies are.
  - `openKeys` (optional): option keys a locked copy still lets the visitor change (for example `showName`); each must be a key of `options.defaults`.
- `face` (optional): the card's own design, used while the visitor's surface is Default. `none` (the default when left out): the card draws itself with no frame (the clock, the search bar). `card`: the grid draws a Fenix Card around it. Every card has the surface choice; Solid, Transparent and a colour always draw a Card.
- `facePadding` (optional): `sm` (the default) or `none` for a card whose content fills its face edge to edge.
- `textOnPage` (optional): true for a `face: 'none'` card whose Default design draws text straight on the page, with no fill under it (the favorites strip's name). The platform then keeps that text readable on the background, as it does for every card under Transparent (FT-C7 d).
- `defaultHidden` (optional): true for a card that starts off the page for a new visitor (it waits in the widget gallery to be added). It counts only while nothing is stored at `grid.hidden`; the first hide or show writes the whole list (the defaults included), and from then on the stored list decides. A visitor whose list is stored keeps whatever they see.
- `render(box)`: draws the card. `box.size` is the offered size as `"WxH"` (for example `"2x1"`; undefined for a card with no `sizes`), `box.w` and `box.h` the cells, `box.t(key)` the card's word in the current language, `box.options` the options of this card or copy (stored, else the defaults; a locked copy's own options), and `box.id` the id of this card or copy, `box.language` the page's language, `box.preview` true when the card is drawn as a still picture in the widget gallery (no fetch, no timers, no outside icons; FT-C10), and `box.openOptions` which opens this card's options sheet (undefined where the sheet can't open, such as a preview, so the card hides its button). Also on the box:
  - `box.setOptions(next)`: stores new options for this card or copy (a locked copy keeps only its `openKeys`); undefined where nothing is stored (the gallery's preview). The card never writes the store itself (FT-T1); this is the one way a card changes its own options from its parts.
  - `box.surface` (`'default' | 'solid' | 'transparent' | 'color'`, unset means `default`) and `box.surfaceColor` (the picked css colour when `surface` is `color`): the visitor's choice for this card. The platform draws the surface; a card that also draws a fill of its own draws none under `transparent`, and uses `surfaceColor` under `color`.
- `menu(box, tools)` (optional): the card's own rows in the homepage's right-click menu (FT-U2 b); the page puts them between its common rows. It returns a list of `CardMenuItem`: `item` (`id`, `label`, `onSelect`, `disabled?`), `check` (`checked`, `onSelect(next)`), `radio` (`value`, `choices`, `onSelect(value)`), `sub` (`items`) and `separator`. `box` is the card's box without `w`, `h`, `size` and `preview` (the menu is built away from the grid cell). `tools` is `{ setOptions, openOptions?, locked, send(command), store, target: { href? } }`: `send` tells the card on the page to do something only it can do (`useCardCommand`), `target.href` is the link under the pointer. Labels come from the card's words files, in English and Arabic (FT-W1). A card never draws a menu itself, and every row must also be reachable from the card or its options (FT-U2 e).

## Options, copies and surface: what the platform keeps

A card never touches this storage (FT-T1); the platform does, through `useCardSettings` (`app/src/platform/cards/useCardSettings.ts`).

- `card.<id>.options`: the options of a card or copy, under `options.version`.
- `grid.copies`: the copies the visitor made, `[{ id, of }]`. Their ids are the card id, a dash and a number from 2 (`favorites-2`); a copy of a built-in copy is a copy of the card.
- `card.<id>.surface`, version 2: Default (nothing stored), `solid`, `transparent`, or a css colour from Fenix's ColorSwatchPicker.
- Duplicate makes an editable copy with the same options and surface.
- `grid.hidden` (version 1): the ids taken off the page. Remove in the options sheet only hides (`hide(id)`); nothing is deleted, so a removed card or strip, built-in or the visitor's, keeps its options, surface and copy, and `show(id)` brings it back to its layout home (AnchorGrid appends a card that has none). `toGridCards` draws only what is on the page.
- `entries` lists every card and copy known, removed ones included: `{ id, cardId, label, locked, isCopy, isVisitorCopy, onPage }` (plus the spec and words). `label` is in the language given as the third argument of `useCardSettings` (English if left out).
- `addCopy(cardId)` makes a visitor copy with the card's default options and returns its id (undefined when the card allows no copies). `canAdd(cardId)` is true when the card allows copies, or when a single-instance card is not on the page.
- `deleteCopy(id)` deletes a visitor's own copy for good, with its options and surface; built-in copies and plain cards can't be deleted. It is offered from the gallery, with a confirmation, never in the options sheet.
- Card tests keep calling `card.render({...})` directly and pass `options` (the defaults) and `id` in the box.

## What a card may not do

- Call the network from its parts: no `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` or `sendBeacon` (FT-C4). Outside data comes through a data client in `app/src/platform/`.
- Import another card.
- Touch browser storage; it keeps data through the device store (FT-T1, FT-C6).

## The check

`app/src/platform/cards/cards.test.tsx` runs with `npm run check`. It fails, naming the folder and the fix, when a folder has no `card.tsx`, misses a words file or a key in one language, offers no sizes (and no `freeResize`) or more than three (more than `maxSizes` when the card has that exception), has a size wider than the grid, has `freeResize` bounds that are not whole cells, reversed or wider than the grid, has `options` with a bad version or defaults, lists a built-in copy whose id is not the card id and a name, ends in a number, repeats, is not locked or has a `nameKey` missing from a words file, lists `openKeys` that are not options, lists built-in copies without `options`, starts at a size it does not offer, has an id unlike its folder name, declares an outside address without its reason or time, or calls the network from its parts.

Test cards for the check itself live in `app/src/platform/cards/fixtures/`, outside `src/cards/`, so the app never shows them.
