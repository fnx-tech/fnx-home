# Card platform

What every card shares: discovery of `src/cards/<id>/`, the contract check, the card list for Fenix `AnchorGrid`, and the card options sheet. The card folder contract is `contracts/card.md`.

## Files

- `types.ts`: `defineCard` and the card types.
- `entries.ts`: which cards are on the page (plain cards, built-in copies, the visitor's copies), their names and effective options, and the storage keys.
- `useCardSettings.ts`: the hook that keeps options, surfaces and copies in the device store, with duplicate, hide and show, addCopy and deleteCopy.
- `registry.tsx`: `toGridCards(folders, language, data?)`, the Fenix card list.
- `CardOptionsSheet.tsx`: the sheet opened from a card's options button in edit mode; it hands the card's own options part the card's box on the page (`box`: cells and px, from the page's `boxOf`; only the clock's part reads it). A change to the surface or to the card's options shows a short Fenix toast "Saved" (`card-options.saved`) once the changes pause for 600 ms.
- `CardFace.tsx`: the face around every card.
- `useBoxSize.ts`: the real pixel size of the element it is given to. `useFitCount.ts`: how many of a row or column of parts fit whole in the element it is given to (the caller hides the rest with `hidden`); prayer-times, internet-view and embed use it.
- `useBackdrop.tsx`: the background's tone as the page background publishes it (`publishBackdrop`, `useBackdrop`), and `OnBackdrop`, which keeps text drawn straight on the background readable.

## Surface

The options sheet offers four surfaces. The choice is stored at `card.<id>.surface`, version 2: `solid`, `transparent`, or the picked colour (css form); Default stores nothing.

- Default: the card's own design. A card whose spec says `face: 'card'` gets a Fenix `Card`; any other (`face: 'none'`, e.g. the clock) draws itself with no frame.
- Solid: always a `Card` with Fenix's standard fill, for both kinds of card. It is the only choice that adds a `Card` to a `face: 'none'` card.
- Transparent: Default with the fill removed. A `face: 'none'` card gets no `Card` and no padding (same size and edges as Default) and draws no fill of its own; a `face: 'card'` card gets a see-through `Card` (Fenix `Card` `surface="transparent"`).
- Colour: Default with the picked fill (`surfaceColor`). A `face: 'none'` card gets no `Card` and no padding and paints the colour itself; a `face: 'card'` card gets a `Card` filled with it. Choosing "Colour" in the sheet with no colour stored applies the first swatch at once, so the choice shows on the card; picking another swatch changes it.

`CardFace` draws the frame through Fenix `Card`'s `surface` and `surfaceColor`, so the app sets no colour itself. A card is told the choice in `CardBox`: `surface` (`default`, `solid`, `transparent` or `color`) and, for `color`, `surfaceColor`. The picked colour is data the visitor chose, not a colour the app chose (the one B1 a2 exemption of this platform).

## Text on the background

Under Transparent a card's text sits straight on the page background, and so does the text of a `face: 'none'` card whose spec says `textOnPage` under Default (the favorites strip's name). Scenes and pictures ignore the colour mode, so a light page can have a dark background (a night scene) and a dark page a light one (FT-C7 d).

- The page background (`src/looks/background`) publishes its tone, `dark` or `light`, with the colour mode: `publishBackdrop({ tone, pageDark })`. The tone is also on the root element as `data-backdrop-tone`. It is undefined when it could not be measured.
- `CardFace` wraps that text in `OnBackdrop`, which picks one of three (`backdropFit`):
  - `none`: the page's tokens already suit the background; nothing is added.
  - `dark` (a light page on a dark background): a nested Fenix provider under `.dark`, with the page's brand and style, so every Fenix token inside is the dark one, fills of buttons and fields included; the text colour is `text-foreground`, inherited.
  - `halo` (a dark page on a light background, or an unknown tone): the text keeps its tokens and gets a soft halo in the page's `--background` token (text-shadow, and a drop-shadow on SVG). Fenix has no light theme inside a dark page, so this is the only way that uses Fenix tokens alone.
- No fill, chip or badge is added: Transparent stays see-through. Every wrapper is `display: contents`, so the card's layout does not change. A card reads nothing; the tokens it already uses change under it.
- Portalled parts (dialogs, sheets, popovers) sit outside the wrapper and keep the page's own tokens.

## Right-click menu

A spec may have `menu?: (box, tools) => CardMenuItem[]` (`types.ts`): its own rows in the page's right-click menu (FT-U2). The rows are plain data (`item`, `check`, `radio`, `sub`, `separator`); the page draws them with Fenix's ContextMenu and puts them between the common widget rows (Options…, Background style, Duplicate, Remove). `box` is the card's words, language, options and id (no size: the page builds the menu away from the grid cell). `tools` can store new options (`setOptions`), open the options sheet (`openOptions`, absent in the gallery's preview), tell whether the copy is `locked`, read the device store, and see what was under the pointer (`target.href`, for the favorites strip's sites).

What only the card itself can do goes through `useCardCommand.ts`: the menu calls `tools.send('refresh')`, the card listens with `useCardCommand(box.id, 'refresh', handler)`.
