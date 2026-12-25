# from-fenix

The From Fenix card (plan D9, Task 9): announcements from the Fenix team, from one file on our server.

## What it shows (FT-C3: each size is designed, not stretched)

| Size | Parts |
|---|---|
| 3×2 (start) | the latest current announcement: its date, a `Badge` "New" while unseen, its title (two lines), and "Read more" when it has a link. |
| 4×2 | the latest three, one line each, with the "New" badge at the end of an unseen one. |
| 4×4 | the list of current announcements (`ItemGroup` of `Item`s): title, text (two lines), date, link, the badge; the status line and a "Mark all as read" button while something is unseen. The list scrolls when it is long. |

When nothing is current the card shows an `Empty`: "Nothing new".

## The rules

- **Language.** Title and text are written per language; the page's language is used, and a missing one shows English (`inLanguage`). The date is written in the page's language with Western digits.
- **End date.** An item with `endDate` is shown through that day and hidden the day after, by the visitor's own day (`platform/announcements/visible.ts`).
- **Order.** Pinned first, then the newest by date.
- **Seen ids.** Kept under `card.from-fenix.seen` (a list of ids, version 1). An id is added when the visitor opens an item's link or marks all as read (the button, or "Mark all as read" in the right-click menu). Ids the server no longer lists are dropped when the list is saved, so it cannot grow for ever. A preview writes nothing.
- **Single instance.** The card has no `copies`, so the page holds at most one.

## Choices

- **an item counts as seen only when the visitor acts** (opens its link, or marks all as read), not merely when the card is on the page. Showing a card does not prove it was read; the badge goes on staying until the visitor says so.
- **the announcements are read from the server's `/announcements` endpoint**, with the shape in `contracts/server.md`; the card trusts the shape check and renders what passes.
- **the sizes are 3×2, 4×2 and 4×4.**
- **«من فينيكس»** is the Arabic name (the brand written by sound, as «فينيكس»);
- **the pinned flag only orders**; no separate "Pinned" mark is drawn (the word `card.from-fenix.pinned` is kept but not shown).
- Not checked in a browser: the heights of the 3×2 and 4×2 rows are worked out from the Fenix text sizes. The reviewer's browser check decides.

## Its own design and the surfaces

`face: 'none'`: Default is the card's own tile, `OwnFrame` (`src/platform/cards/OwnFrame.tsx`): the style's own corner, `p-3`, the card colour, a soft shadow and a fine edge. Solid steps aside for the platform's Card; Transparent keeps the content with no fill, shadow or edge; Colour fills the tile with the visitor's colour (FT-C7).

## Where things live

- `card.tsx`: the definition and `render`. `FromFenixCard.tsx`: the container; owns the data, the seen ids and the loading and failed states.
- `fromFenixView.ts`: words and values as one plain object (K3c), using `platform/announcements/visible.ts` for the language, the end date and the order. `FenixSmall.tsx`, `FenixMiddle.tsx`, `FenixLarge.tsx`, `FenixParts.tsx`.
- `stored.ts`: the store keys. `menu.ts`: Refresh and Mark all as read (the card commands `refresh` and `mark-read`).
- The data hook is the platform's `useServerAnswer`.

## Last data and refresh (FT-C6)

Kept under `card.from-fenix.data` (the endpoint's shape, version 1). Asked on opening without a fresh answer and an hour after the last try. A failed fetch keeps the last answer and says "Could not update"; with nothing kept the card says the announcements are not available. In a preview nothing is fetched and the fixture is drawn.

## Outside address (FT-C5)

`https://fnx.tools/api/announcements`, declared in `card.tsx`. The link of an announcement is the visitor's own click, not a request by the card.

Tests: `from-fenix.test.tsx` (each size, the language fallback, the end date, the unseen badge and seen ids, the empty state, the kept data, the preview, the surfaces, the menu) and `src/platform/announcements/visible.test.ts`.
