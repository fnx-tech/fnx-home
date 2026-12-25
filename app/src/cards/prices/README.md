# prices

The Prices card (plan D7, Task 7): the dollar in Baghdad dinars, gold, and the top three coins, from our own server.

## What it shows (FT-C3: each size is designed, not stretched)

| Size | Parts |
|---|---|
| 3×2 (start) | the dollar: its name and "per 100 USD", the 24-hour change in a `Badge`, the price of 100 USD in dinars (3xl, stepped down to 2xl or xl by the box's real width when it would not fit), then "Updated N minutes ago" and the sources as links. |
| 4×2 | the dollar and its change; gold 21 and 18 karat per mithqal side by side; the three coins (symbol and price in dollars) in a row; the status and sources. |
| 4×4 | the 4×2's numbers (the dollar's change wraps under its value when the half column is narrow; the coins without their change, so the graph has room) and a 30-day graph under `Tabs` (Dollar, Coins); the status and sources. |
| 6×4 | two columns. At the start: the dollar (icon, name, "per 100 USD", its change, the price large), the gold (icon, name, unit, its change when present, the 21 and 18 karat rows) and the three coins one per row, each with its icon (the symbol for a coin without its own mark), price and 24-hour change. At the end, full height: the 30-day graph under `Tabs` (Dollar, Coins) as at 4×4. Under both, the status and the first source. |
| 8×6 | the 6×4's numbers with the dollar's price larger and the coins as a list of icon, name with its symbol muted, price and change; both 30-day graphs at once at the end, the dollar above the coins, each under its small title (the tab words with their icons) and no tabs; the status and every source by name, wrapping. |

The sizes are 3×2, 4×2, 4×4, 6×4 and 8×6; `card.tsx` raises the platform's limit of three with `maxSizes: 5`.

Every priced thing has an icon from `PriceIcon.tsx`, each with a Fenix `Tooltip`: the dollar (lucide `CircleDollarSign`), gold (a gold coin drawn in `status-warning`), Bitcoin (lucide `Bitcoin`), Ethereum (a drawn diamond) and any other coin (lucide `Coins`, picked by the server's `id`). The dollar and gold keep their word, with the icon before it, and their icon is decorative with a hover tooltip ("Dollar · per 100 USD", "Gold · per mithqal" from the card's words); the 4×2 dollar's icon is named, because its word drops in a narrow box. Bitcoin and Ethereum rows show the icon and the price with no symbol: the icon carries a hidden name for screen readers and its tooltip reads "Name (SYMBOL)" from the server's values. Another coin keeps its symbol beside the generic icon. A coin's icon, its symbol (when kept) and its price are one unit (`CoinValue`), so the icon always sits beside its own price; a row of coins spreads the units across it. The graph's tabs keep their words alone.

The graph is `ChartContainer` from `@fenix/ui/chart` with recharts. `PricesChart.tsx` draws one kind per instance and is imported with `React.lazy` by the 4×4 part and by `PricesGraph.tsx` (the 6×4's tabs and the 8×6's two graphs), so the chart library is one separate chunk fetched when a size with a graph is first drawn (plan C5, FT-N2). The Dollar tab draws the dinar price; the Coins tab draws each coin's change in percent since the first day (their prices differ by orders of magnitude). Digits are Western in both languages (FT-W3); `format.ts` is the one place numbers are written.

## Missing parts and old prices

The server publishes whatever it has: `dollar` and `gold` may each be absent, and inside `gold` `k21`, `k18` and `change24h` may be. A part that is absent is not drawn and the rest takes its room; no dash, no zero. The 3×2 shows the dollar, else the gold karats, else the coins. At 4×4 the graph has a tab per part present (a lone graph has no tabs, none at all with neither). At 6×4 and 8×6 a graph exists only for a part that is shown and has history points: with no dollar history the dollar graph is absent, with neither history there is no graph column and the numbers take the full width. An answer with nothing to draw uses the "not available" state. The sources list names only the parts present.

`dollar` and `gold` may carry `postedAt`, the time of the channel post the price came from. When it is over 24 hours old, the day and month ("Dec 17", «17 ديسمبر») sit on a muted line: beside the dollar's unit at 4×2, beside its change badge at 4×4, beside the price at 6×4 and 8×6, and after the gold's first row label at 4×2, 4×4, 6×4 and 8×6. The 3×2 has no room and leaves it out. `postedDate` in `format.ts` writes it.

## Choices

- **one dollar rate.** `contracts/server.md` fixes one number, `dollar.iqdPer100`. The card shows that one number labelled "per 100 USD". Buy and sell need the contract and the client's shape check to carry two numbers first; then the 3×2 shows both and the 4×2 and 4×4 show them on the dollar line.
- **gold is per mithqal in dinars, 21 and 18 karat only**, as the contract says.
- **the top 3 coins and their order come from the server** (market value, no stablecoins). The card shows `coins[]` as given and does not filter.
- **which Telegram channels** feed the dollar and gold is the server's business. The card credits whatever `sources` and `coinSource` name, each once, as a link to the source's page.
- **the source credit sits on the status line** of every size (the links shrink with an ellipsis on the small size, after "Updated …"; the 8×6 lists every source by name, wrapping).
- Checked in a browser at 52 px squares: with the coins' change badges in, the 4×4's graph had no height and the dollar's badge ran into the gold column, so the coins' badges were dropped at 4×4 and the dollar's badge wraps.

## Its own design and the surfaces

`face: 'none'`: Default is the card's own tile, `OwnFrame` (`src/platform/cards/OwnFrame.tsx`, shaped as the weather card's window): `rounded-3xl`, `p-3`, the card colour, a soft shadow and a fine edge. Solid steps aside for the platform's Card; Transparent keeps the content in the same place with no fill, shadow or edge; Colour fills the tile with the visitor's colour (FT-C7). Tests: "its own design under each surface" in `prices.test.tsx`.

## Where things live

- `card.tsx`: the definition (id, sizes, `outside`, menu) and `render`, which hands the app's `serverClient` to the container.
- `PricesCard.tsx`: the container (K4). Takes `client` and `store` as props so a test passes a client on a fake fetch and a memory store. Picks the part by `box.size`.
- `pricesView.ts`: the words and formatted values as one plain object (K3c). `format.ts`: the numbers.
- `PricesSmall.tsx`, `PricesMiddle.tsx`, `PricesLarge.tsx`, `PricesWide.tsx` (6×4), `PricesGrand.tsx` (8×6), `PricesChart.tsx` (lazy), `PricesGraph.tsx` (the graphs of the two widest sizes), `PricesParts.tsx` (change badge, sources line, labelled value, coin rows, the dollar and gold blocks of the two widest sizes).
- `stored.ts`: the store key and the refresh time.
- `menu.ts`: the right-click row, Refresh (the card command `refresh`).
- The data hook is the platform's `useServerAnswer` (`src/platform/server/useServerAnswer.ts`).

## Last data and refresh (FT-C6)

The answer is kept under `card.prices.data` (the endpoint's shape, version 1, with the time it was written) by the server client's `getCached`. On opening, a kept answer is shown at once with "Updated N minutes ago"; a fetch starts when there is none or 15 minutes after the last try. A failed fetch keeps the last answer and says "Could not update"; with nothing kept the card says the prices are not available. In a preview (`box.preview`) nothing is fetched and no timer runs: the card draws the contract's fixture (`platform/server/fixtures/prices.ts`, already in the shape `contracts/server.md` fixes, `pricesFixture`, the full sample, which also keeps the preview; `pricesDollarOnlyFixture`, `pricesGoldK21OnlyFixture` and `pricesRealFixture` exercise missing parts).

## Outside address (FT-C5)

`https://fnx.tools/api/prices`, declared in `card.tsx` with the reason and when. The built site calls it; in development and tests `SERVER_BASE` is empty, so nothing is requested and the client answers from the fixture. The source links are the visitor's own clicks, not requests by the card.

Tests: `prices.test.tsx` (each size from the fixture, the graph loaded by the sizes with a graph only, stale and failed states, Arabic, the preview, the surfaces, the menu row).
