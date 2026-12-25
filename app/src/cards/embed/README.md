# embed

The Embedded page card: a Google Calendar, a OneDrive folder or any https page, shown in an iframe. Free size (min 4x3, max 20x12, starts 6x4). Copies are allowed, so a visitor can have a calendar and a OneDrive at once.

## Options

`options` (version 1): `{ preset: 'calendar' | 'onedrive' | 'custom', address: string, name: string }`. The options sheet draws `EmbedOptionsPart` (Fenix `ToggleGroup`, `Input`, `FieldDescription`, `FieldError`). Each preset has a line telling the visitor where to get the embed link.

| Preset | Quick-start hint |
|---|---|
| Google Calendar | where to get the embed link (`calendar.google.com/calendar/embed...`) |
| OneDrive | where to get the embed link (`onedrive.live.com/embed...`) |
| Custom | paste any `https` address |

Presets only suggest: they never restrict. Any valid `https` address is framed, whichever preset is picked; only "must be https" and "must be a valid URL" are checked (`embedAddress` in `options.ts`). An address that fails shows an error in the options and "This address can't be shown" on the card.

Many sites refuse to be framed (X-Frame-Options / CSP) and that cannot be detected across origins. So a card 12 rem high or more always shows, beneath the frame, one sentence ("Blank or showing an error? This page may not allow being shown here.") with an "Open in new tab" Button; a shorter card keeps a small icon Button (Fenix `Button`, `Tooltip`) in its top corner instead. The browser fires `load` for a blocked page as for any other and shows no readable error, so no page can tell a refusal from a slow load. The options carry the hint "Some sites don't allow being shown inside other pages; use Open in new tab for those."

## Display

An iframe with one `sandbox` for every page (`SANDBOX` in `options.ts`: `allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox`; never top navigation, downloads or modals), `referrerpolicy="no-referrer"`, `loading="lazy"` and a title (the name, else the preset's name). With no usable address the card shows an empty state (Fenix `Empty`; in a box under 12 rem high its padding is trimmed to 12 px and only the title, then the button, then the description that fit whole are drawn) with a Button that opens the card's options (`box.openOptions`, wired by `HomePage` through `toGridCards`). The Button is hidden where `openOptions` is missing, and the widget gallery's preview never loads a page.

## Its own design and the surfaces

`face: 'card'` with `facePadding: 'none'`: the look's one Card frame holds the page, or the empty state, edge to edge under every surface (Default, Solid, Transparent, Colour). The card draws no frame of its own.

Tests: "one frame under each surface" in `embed.test.tsx`.

## Outside

Declared in `outside` generically (FT-C5): the page address the visitor sets, contacted only when they set one (framed, or opened by Open in new tab). No fixed host is listed; nothing is contacted by default.

## Google Notes and Sticky Notes

Google Notes (Keep) and Microsoft Sticky Notes have no official embed address, so this card does not offer them and does not fake them. Custom accepts any https address, but those two services give none to use.

Tests: `embed.test.tsx`.

## Right-click menu

Reload (the card command `reload` gives the frame a new key) and Open in new tab (left out when the right click was on the card's own open button, which already has the link rows). A right click inside the framed page belongs to that page, not to us.
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
