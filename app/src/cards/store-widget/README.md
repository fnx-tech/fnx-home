# store-widget

The Added widget card: runs one widget the visitor added (from the store, a link or a file) in a sealed frame. Every added widget is a visitor's copy of this card (`store-widget-2`, `-3`, ...), so place, size, surface, hide, Undo, duplicate and backup work as for any copy. The card itself starts hidden (`defaultHidden`); its name for each copy is the widget's own name in the page's language (`nameOf`, `entryLabel` in `platform/cards/entries.ts`).

## Options

`options` (version 1, `options.ts`): `id`, `from` (`store`, `link`, `file`), `version`, `tier` (`stable`, `beta`), `file` and `sha256` (a store widget's file and fingerprint, to download it again), `fileId` (a private widget's file in the file area), `settings` (what the widget saved), `info` (name, author, sizes, declared addresses, copied when it was added) and `withdrawn` (the store's reason; empty when not). The card has no options part: the Store tab writes the record.

## Display

1. The card reads the kept file (`useKeptCode.ts`): a store widget through `readKeptFile`, downloaded again and fingerprint-checked by `ensureKept` when the device no longer has it; a private widget from the file area. The page is built by `buildFrameDocument` with the widget's declared addresses. The page is rebuilt only when the file, version or declared addresses change, never on a saved setting.
2. One `<iframe>` with no `src`, `srcdoc` set, `sandbox="allow-scripts"` only (`FRAME_SANDBOX`), `referrerpolicy="no-referrer"`, a title (the widget's name). No flag may be added.
3. Beta: a Fenix `Badge` in a strip above the frame, outside it, while the tier is `beta`.
4. States without a frame: no widget set, loading, file missing from the device, needs a connection, failed (download, fingerprint, storage, or no `fnx:ready` within `READY_TIMEOUT_MS`), withdrawn. Failed and offline have Try again. "File missing" has Add it again, which asks the page (`box.addFromFile`) to open Add from file for this widget only (`MissingFile.tsx`, `features/home/AddAgainDialog.tsx`); a file of another widget id is refused, and a kept file points the copy's options at it (`from` becomes `file`).
5. The gallery preview (`box.preview`) draws no frame and makes no request: name and sizes from the saved info.

## Messages

`useFrameBridge.ts` with `platform/widgets/bridge.ts`. A message counts only when `event.source` is this frame's own `contentWindow` (`event.origin` is `null` for every sealed frame and is never read), and only `fnx:ready` and `fnx:save` are understood, with no extra field. On ready: settings, then size (`WxH`), language and theme; size, language and theme again when they change. The theme comes from `pageTheme.ts`: probe elements styled by the page's own roles. A save over 64 KB is refused with a badge; any other is stored through `box.setOptions`. All sends use the target `"*"`.

## Size

Free size between the smallest and largest declared size, columns and rows each on their own (`boundsOf`). With no widget set: 1x1 to 4x4, starting 2x2.

A notice (`Notice.tsx`) in a box under 200 by 150 px draws its small face: the icon as a square ghost button (no style's brackets or padding, so it fits a 40 px square) that opens the explanation, named by the title, with the short title under it across the card's width, wrapping between words only. Under 80 px the icon stands alone and its tooltip shows the title.

## Outside

`https://fnx.tools/widgets/`: the store list once a day and the widget files, only once the visitor added a widget. The addresses a widget contacts are shown before adding and enforced by its frame, not declared here.

Tests: `store-widget.test.tsx`, `src/platform/widgets/bridge.test.ts`, and the `nameOf` test in `src/platform/cards/cards.test.tsx`.
