# gallery

`WidgetGallery`: a dialog (the whole screen on a phone) with a tile for every card and every strip, to put them on the page. It stays open, so several can be added in a row.

- Every card and strip sits in one grid (a card six squares wide or more takes two columns). A tile shows a preview of one fixed height, the name, one line (the card's description) and the action; a strip's tile also names its card in small type. Removed widgets keep their tile: "Add back" puts them on the page again (`settings.show`).
- A card that allows copies (the strips) also gets a "New strip" tile (`settings.addCopy`) while `canAdd` allows another.
- A single-instance widget already on the page is shown as placed: the tile is dimmed and carries an "On page" badge instead of a button.
- A strip is never deleted when it is removed from the page; it stays here, ready to add back. Only a strip the visitor made ("Yours") has a delete button, and it asks first. Adding reports its id through `onAdded`, so the page can offer Undo to remove it again.
- Search filters tiles by name and description. Words come from `words/` (en, ar); the cards' own words come from their folders.
- Built from Fenix parts only; no manual memo (React Compiler).

## Previews

- Each preview is the card at its start size, drawn through the page's own `CardFace` and scaled down to the tile. It is not interactive (`inert`, `aria-hidden`).
- The box passed to the card has `preview: true` (`CardBox.preview`): the card draws a still picture, with no fetch, no timers and no outside icons. The weather card shows its built-in sample forecast (`src/cards/weather/previewSample.ts`) when nothing is saved.

## Lazy tiles

A tile mounts its card only when it comes within 200px of the view (`IntersectionObserver`). Until then a box of the same size holds the place, so nothing shifts. Without `IntersectionObserver` (tests) the card mounts at once.

## Store tab

The gallery has two tabs, Widgets and Store. The Store tab (`StoreTab.tsx`, state in `useStoreTab.ts`) mounts, and fetches `store.json`, only when it is opened; no widget file is requested until Add.

- Tiles: each Stable version; with "Show Beta widgets" on (off by default, kept only while the tab is open) also a widget's newer Beta version, labelled "Beta: not reviewed". A tile shows name, author, version, sizes, the addresses it contacts and a "Report this widget" link (`reportAddress`, one constant in `storeTab.ts`). No icon is fetched: a plain icon stands in, so opening the tab downloads nothing but the list.
- A collection toggle and the gallery's search filter the tiles. States: loading, list failed with the saved list and its age, no list ever kept (needs a connection), empty.
- Add downloads the file, checks its fingerprint and keeps it (`ensureKept`), then puts a new copy of the `store-widget` card on the page (`useAddWidget`: `addCopy` with the record) and reports its id through `onAdded` for Undo.
- Add from link and Add from file (`AddFromLinkDialog.tsx`, `AddFromFileDialog.tsx`, shared `usePrivateAdd.ts`): the warning first, then the file is read and kept, then the review (who made it, the addresses, "Fenix has not reviewed it") and only then the Add button. Cancel or closing deletes the kept file. `AddFromFileDialog` also serves a card whose private file is gone (`expectedId` refuses another widget's file).
- Your widgets: the copies of the `store-widget` card with a widget set, with tier or "Private", version, On your page or Add back (not for a withdrawn one) and delete after a confirmation. The Widgets tab leaves the whole `store-widget` card out (its empty "No widget set" tile and its "New strip" tile).
- `storeDeps` on `WidgetGallery` replaces the list client and the file area in tests.

Test: `npx vitest run src/features/gallery`.
