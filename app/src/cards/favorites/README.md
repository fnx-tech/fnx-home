# favorites

Card `favorites`: one favorites strip. It replaces the shortcuts card. It is free-size (`freeResize` 2x1 to 20x6, `sizes` empty, starts 12x1) and allows copies.

## What it shows

- The strip's name, unless "show name" is off. From two rows tall the name has a row of its own; in a one-row strip it sits in the flow and takes two places.
- Its sites' favicons flowing in lines (`flex-wrap`, aligned by the `align` option). `useStripFit.ts` renders every site and the "+N" button, measures their real widths and the row height, and `measuredSites` (`capacity.ts`) takes `lines = floor(height / (row + gap))` and shows only the sites that fit completely, the button last on the last line. It measures again when the container or any drawn item changes size (ResizeObserver), when the web fonts finish loading (the names grow wider while the container keeps its size), and on a change of sites, names, icon size or labels; after each measure, while a drawn item still sits past the container's edge, one more site goes behind the button. Before the first measurement and where there is no layout (jsdom) it estimates at 64 px a cell. The "+N" button opens `AllDialog.tsx`: search, and cards or table (kept as `card.favorites.dialog-view`).
- When more do not fit, the "All n" button opens a Fenix `Dialog` with every site.
- Each site is a link (same tab), drawn as a button or a plain link by the surface, with its favicon (`Avatar`, `AvatarImage`, a `Skeleton` as the fallback while the icon loads or if it never does). Its name sits beside the icon while "show the site names" is on; otherwise it is the tooltip. No letter marks.
- An empty strip shows Fenix `Empty`.

## Its own design (the surface)

`face: 'none'`: the strip draws its own look (`Strip.tsx`, `SURFACE`), so Default is not the same as Solid. Only Fenix parts.

Every surface draws the same buttons (`SiteButton.tsx`): a Fenix `Button` of the default variant, so the fill, edge, shadow, corners and focus ring come from the style; the app sets only the height and the padding. The height follows the icon size: a 20 / 24 / 32 px tile in a 28 / 36 / 44 px button (sm / md / lg), centred. Padding: before the tile as much as above it (4 px sm, 6 px md and lg), 8 px between the tile and the name, 12 px after the name, all logical so it mirrors in Arabic. Each favicon sits on a tile in `bg-primary-foreground`, so odd favicons look alike: a square with the style's card corner at the Avatar step of its size (`rounded-cards-xs` for 20 and 24 px, `rounded-cards-sm` for 32 px), so a square favicon is not clipped. With the site names off the button is a square around the tile (`shape="square"`, so the terminal style's brackets are not drawn loose beside the icons) and the name is the tooltip. The surface changes only what is under the buttons:

- **Default**: nothing under them.
- **Solid**: the platform's Fenix Card (`CardFace` draws it); the strip draws nothing of its own.
- **Transparent**: the page, no card, fill, edge or shadow.
- **Colour**: a Fenix `Card` with `surfaceColor` = `box.surfaceColor`. The card changes only the fill, so the text stays the theme's foreground: AA on the pale picked colours the colour picker offers.
- The "All n" button (`AllButton`, `SiteButton.tsx`) is the same button on every surface: the same height and padding mirrored (12 px before the label, the count as a Fenix `Badge` at the end, no icon).
- The card is paint around the flow; the buttons are the items `useStripFit` measures. The frame carries `data-surface` (`buttons`, `card`, `none`, `colour`).

## Built-in strips

`favorites-ai`, `favorites-social` and `favorites-study` are locked copies (`copies.builtIn`, `locked: true`) with the sites the shortcuts card had. `showName`, `showSiteNames`, `iconSize`, `align` and `order` stay open (`copies.openKeys`), so a visitor can reorder even a locked strip; adding, removing and editing sites stay closed. Duplicate (platform) gives an editable copy.

## Icon size: Auto

`iconSize` is `auto` (the default), `sm`, `md` or `lg`. Options version 3: a saved strip keeps the size the visitor saved (`upgradeOptions`); only a missing or unknown size becomes `auto`. Auto compares, in the strip's real height, one line of large buttons with two lines of small ones (only when two lines of small fit), using the measured widths (`useStripFit.ts` probes large, then small, and `autoFit` in `capacity.ts` decides): the one that shows more sites without overflow wins, large on a tie. Before the first measure and where there is no layout it draws large from the 64 px estimate.

**Tiles in a large box.** Under Auto, when the strip's frame holds two rows of the smallest tile (104 x 88 px) and every site gets a tile, the sites are a grid of tiles instead of lines of buttons (`tileGrid`, `capacity.ts`): the column count whose rows fill the area with tiles nearest 1.2 wide to 1 tall, an empty place in the last row counting against it. Each tile is the same Fenix Button stretched to its cell (`SiteButton`, `tileScale`): the icon tile over the name, centred; a 40 px icon tile and body text (regular), or from 160 x 140 px a 56 px icon tile and larger text (roomy). `useTilesFit.ts` checks the drawn tiles before paint and after the fonts load: while a name or icon is cut it steps to compact tiles (small text, less padding), then one column fewer at a time, then back to the buttons. A one-row strip and a manual size never draw tiles.

The alignment option is three icon toggles (Start, Center, End; Arabic mirrors the icons), each with an `aria-label` and a tooltip.

## Options (version 4)

Version 4 added `order`: the site ids in the order the strip draws them. `sites` keeps the stored list (so a locked strip's sites never change); `orderedSites` (`options.ts`) puts the ids `order` names first, then the rest in their stored place, skipping unknown ids. A missing `order` is `[]` (the stored order). The strip, the "All n" dialog and the options list all use it.

`{ name, nameKey?, showName, order, sites: [{ id, address, name, nameKey?, nameSet?, icon?, customIcon?, refreshed? }] }`. A built-in strip and site carry a `nameKey` into this card's words; renaming drops it.

The options part (`OptionsPart.tsx`): "show name" (every strip); on unlocked strips also the name, "Add a site", and per site rename, custom icon address, refresh, remove.
- The order: a Fenix `SortableList` (column; pointer, touch and keyboard) of the sites, each row with the icon tile and name. On an unlocked strip a row also has the edit fields, refresh and remove. On a locked strip a row is the icon and name only, and the list is `disabled` only if `order` is not in `openKeys`. A reorder writes `order` and never touches `sites`.

- Add a site: the address gets `https://` if it has none; the icon is the site's own `/favicon.ico`; the name is the domain and the icon `/favicon.ico` until the page-info endpoint answers with the page's title and icon link (no server, or a failed call, keeps them).
- Refresh asks `fetchPageInfo` again and makes the browser load an outside icon again; a name the visitor typed is kept.

## Source: a bookmark folder (Task 16)

`options.source` (`{ kind: 'bookmarks', folderId, folderName }`, optional) makes an unlocked strip take its sites from a bookmark folder of the visitor's browser, through the extension (`platform/extension`, `contracts/extension.md`). It is read-only and reads the folder again when the strip opens and when the visitor comes back to the page.

- `Strip.tsx` calls `useBookmarkSites` (nothing is asked when there is no source, nor in a still preview) and maps the bookmarks with `bookmarkSites.ts` to ordinary sites (`bookmark-<id>`, named by the bookmark's title, the site's own `/favicon.ico`). Everything after that (measured fit, Auto size, buttons or links, the All n dialog) is untouched. The strip's own `sites` are kept but not shown while a folder is the source; `order` does not apply.
- In place of the sites `BookmarkNotice.tsx` shows a Fenix `Empty`: a skeleton while loading; "Needs the browser extension" (with the store link once `STORE_LINKS` has one); "Allow bookmarks" (a button that opens the extension's window); "That folder is gone"; "could not be read"; or "the folder has no sites".
- `SourcePicker.tsx` (in the options of an unlocked strip): "Added by hand" or "A bookmark folder", then a Fenix `Select` of the folders (path and name). Choosing "a bookmark folder" changes nothing until a folder is picked; going back keeps the sites added by hand. With a source, the add-site field and the sortable list are hidden, and the right-click menu adds no edit or remove row. Locked built-in strips show none of this and never ask the extension anything.
- Options version stays 4: `source` is optional and `readOptions` drops one that is not valid, so a saved strip reads as before.
- The one declared outside address is unchanged: a bookmarked site's `/favicon.ico` loads from that site like an added site's.

## Icons and outside addresses

- Built-in sites' icons are shipped from our own site (C10): `app/public/favicons/<domain>.<ext>`, written once by `app/scripts/fetch-favicons.mjs`, with `SOURCES.md` and `index.json` beside them. The same script fetches the search engines' icons for the search card. Run it by hand, not in the build.
- Icons of sites the visitor adds load straight from those sites in the visitor's browser (exception C11 to FT-N1 and FT-C5). That is the card's first declared outside address.
- The second is our page-info endpoint, reached through `platform/server` (`fetchPageInfo`); it gets only the address the visitor typed. The card's parts call no network themselves (FT-C4).

## Files

- `card.tsx`: the definition. `Strip.tsx`: the face. `SiteLink.tsx`: the site's favicon (`SiteIcon`). `SiteButton.tsx`: one site as a button, and the "All n" button. `OptionsPart.tsx`: the options.
- `options.ts`: shape, defaults, the built-in strips. `sites.ts`: the built-in sites and their icon files. `siteInfo.ts`: addresses, names, icons, `fetchPageInfo`. `capacity.ts`: the estimate and the tile grid. `useStripFit.ts`: the measurement. `useTilesFit.ts`: the tiles' cut check.
- Words: site names are brand names, the same Latin text in both languages.

## Right-click menu

On a site: Edit site… (opens the options sheet) and Remove from strip. Open in new tab and Copy link are the page's link rows. A locked built-in strip adds nothing.
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
