# context-menu

The homepage's own right-click menu, in place of the browser's (rule FT-U2). One Fenix ContextMenu around the page's root element, wired once in `HomePage.tsx`.

## Files

- `PageContextMenu.tsx`: draws the page's root element and the menu. It notes what is under the pointer (the card by `data-card-id`, the nearest link) and hands it to `menuItems`.
- `items.ts`: `menuItems(target, actions)`: the rows for what was right-clicked. Link rows first (Open in new tab, Copy link); then either the page's rows (Add a widget, Edit layout, Background…, Settings…, Light and dark, Language) or a widget's (Options…, the card's own rows from its spec's `menu`, Background style, Duplicate where copies are allowed, Remove). `PageActions` is what HomePage lends it: language, edit mode, the sheets, the card settings.
- `contextMenu.test.tsx`, `cardMenus.test.ts`: the tests.

## Behaviour

- The browser's own menu stays for text fields, textareas, editable text, while text is selected, for Shift + right click, and for overlays drawn outside the page (sheets, dialogs). The component stops the event before Fenix's trigger sees it and does not prevent the default. Shift counts only for a mouse right click (button 2), so Shift + F10 still opens ours.
- The ContextMenu key and Shift + F10 open it at the focused element; a long press opens it on touch (Radix, through Fenix). The touch spot is noted on `pointerdown` (nothing is stopped), and a drag cancels the press, so dragging in edit mode is not affected.
- Remove hides the widget and shows the page's Undo toast (`widget.removed`), the same as the options sheet.
- Background… and Settings… open the same settings sheet: the sheet has no way yet to open at one section.
- A right click inside an embed card's frame goes to the framed page, which is another document; the menu opens on the card's bezel around it.
