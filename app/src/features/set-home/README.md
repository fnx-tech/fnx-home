# set-home

Set fnx.tools as the browser's homepage. The extension itself is not part of this folder; its page side is `platform/extension`.

- `HomeOffer`: a Fenix `Dialog` (`HomeOfferDialog`, loaded only when it shows) with the two ways to open fnx.tools every time, as the welcome's last page draws them (`FinishChoices`, with the welcome's own words): links to `/extension` (where the browser has an extension) and `/make-home`. Its buttons are "Not now" and "Done". Mounted by `HomePage`. The steps are on those pages (`features/pages`), not here.
  - **Order:** it waits for `welcome.done`. Finishing the welcome, or its "Don't show again", counts as "Not now" (`usePauseOffer`, 30 days); the welcome's "Later" changes nothing.
  - **"Not now"** (or closing the dialog any other way than "Done") hides it for 30 days; **"Done"** hides it for good. Both are kept in `home.offer` (`{ hiddenUntil?, done?, homepage? }`, version 1; `offerState.ts`).
  - **`?home=1`:** the address the pages show and copy is `HOME_ADDRESS` (`https://fnx.tools/?home=1`). Opening the app with it keeps `{ done: true, homepage: true }` (fnx.tools is this browser's homepage) and hides the offer for good. The query stays in the address.
  - **Extension:** the offer shows only when the extension has answered that it is not there (`useExtensionPresent`); while it is being asked, or when it is installed, nothing shows.
- `SetHomeSection`: the settings section: a lead line, two link buttons to `/extension` and `/make-home` (the extension's first and the homepage's second only when a store link is set for the visitor's browser, else the other way round and the homepage button is the main one), and the extension's store links as `Item` rows with a "Get the extension" link that opens in a new tab. Mounted by `HomePage` through the settings sheet's `setHome` slot.
- `homeBrowser.ts`: `HOME_ADDRESS`.
- `storeLinks.ts`: re-exports `STORE_LINKS` and `availableStoreLinks` from `platform/extension/storeLinks.ts`, where the links for Chrome, Edge and Firefox live. They are all unset until the extension is published, so no store link shows in the section; set a link there and every place that reads it shows it.
- `offerState.ts` is also read by `features/visitor` (the invitation card shares its "Not now" state shape and the `?home=1` check).

Tests: `set-home.test.tsx` (the offer's links, the 30 days, not after the welcome, `?home=1`, the extension present, the section's links), `sectionOrder.test.tsx` (the order of the section's two buttons).
