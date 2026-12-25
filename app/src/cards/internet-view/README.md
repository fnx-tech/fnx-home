# internet-view

"What the internet sees" (plan D8, Task 8): the visitor's public address, a rough place and provider, and what their browser says about itself.

## Where each fact comes from

- **From our server** (`visitor` endpoint, plan C3): the address (IPv4 or IPv6), the country, city and provider (DB-IP Lite, CC-BY-4.0), a short list of the request headers it received, and the credit text.
- **Worked out on the device** (plan C4, `src/platform/visitor/browserFacts.ts`): browser and version, system, screen size (with the pixel ratio above 1), language and time zone, read from `navigator`, `screen` and `Intl`. These show whatever the server does.

The country and the language are written in the page's language from the browser's own tables (`Intl.DisplayNames`), so Arabic shows «العراق». Digits are Western in both languages.

## What it shows (FT-C3: each size is designed, not stretched)

| Size | Parts |
|---|---|
| 3×2 (start) | the address with a copy button, the country, and the status line. |
| 4×2 | the address with the copy button; rows for the place ("Iraq · Baghdad"), the provider and the browser; the rows that do not fit whole in the box's real height are dropped from the last (`useFitCount`). |
| 4×6 | the address, the note, rows for place, provider, browser, system, screen, language and time zone, a `Table` of the headers the server received (at most six), the data credit and the status line. The rows and the table scroll inside the tile when they outgrow it, so the credit and status line always show; the table is left out when less than its heading and two rows would show under the facts (a cut slice). A value too wide for its row ends in "...". |

Note on the card (4×6): "Shown back to you only. Our server does not store your address." The address is shown back and never stored on the server.

## Choices

- **the sizes are 3×2, 4×2 and 4×6.** The large size needs the headers table and nine rows, which do not fit 4×4's 196 px of content.
- **the last address is kept on the device.** So the address shows its last value when the server cannot be reached, the endpoint's answer, address included, is kept under `card.internet-view.data` on this device only. It is never sent anywhere. This is the one thing the card writes. The server keeps nothing (contract).
- **the DB-IP credit** (the server's `credit` text) is shown at 4×6 only. At 3×2 and 4×2 there is no room for it.
- **the failure is a status line** ("Could not update"), not an `Alert`, so the tile keeps its size; the last address stays on show.
- **browser and system names come from the user agent string**, which a browser can freeze or shorten; a name that is not recognised shows "Unknown".
- Not checked in a browser: the row heights at 3×2 and 4×2 (`Item size="sm"` with its padding trimmed to layout-only classes) are not seen. The reviewer's browser check decides.

## Its own design and the surfaces

`face: 'none'`: Default is the card's own tile, `OwnFrame` (`src/platform/cards/OwnFrame.tsx`): the style's own corner, `p-3`, the card colour, a soft shadow and a fine edge. Solid steps aside for the platform's Card; Transparent keeps the content with no fill, shadow or edge; Colour fills the tile with the visitor's colour (FT-C7).

## Where things live

- `card.tsx`: the definition and `render`. `InternetCard.tsx`: the container; takes `client`, `store` and `facts` as props so a test passes its own.
- `internetView.ts`: the words and values as one plain object (K3c). `InternetSmall.tsx`, `InternetMiddle.tsx`, `InternetLarge.tsx`: one part per size. `InternetParts.tsx`: the address line with the copy button (`copyToClipboard`, `Button` with `tooltip`), the fact row (`Item`), the status line.
- `stored.ts`: the one store key and the refresh time. `menu.ts`: Refresh.
- The data hook is the platform's `useServerAnswer`.

## Last data and refresh (FT-C6)

Kept under `card.internet-view.data` (the endpoint's shape, version 1). The card asks on opening and 30 minutes after the last try (the endpoint has no cache time: it is `no-store`). A failed fetch keeps the last answer and says "Could not update"; with nothing kept the address line says "Not available right now" while the browser facts still show. In a preview nothing is fetched: the fixture (`203.0.113.7`) is drawn.

## Outside address (FT-C5)

`https://fnx.tools/api/visitor`, declared in `card.tsx`. IPv4 and IPv6 have their own host names in the contract; the client's single base address is not split yet (the client is Task 2's, so this card leaves it alone).

Tests: `internet-view.test.tsx` (each size, an IPv4 and an IPv6 address, Arabic, the server down with and without a kept answer, only `card.internet-view.data` written, the preview, the surfaces) and `src/platform/visitor/browserFacts.test.ts`.
