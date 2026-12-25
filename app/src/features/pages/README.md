# pages

The two pages the welcome and the homepage offer link to: `/extension` and `/make-home`. `App` reads `window.location.pathname` once and draws the lazily loaded page for those two paths (a trailing slash counts), the homepage for any other. Links between pages are plain `<a href>`, so each is a full page load; the site's name in the header (`SkyPage`) is the way back to `/`.

- `ExtensionPage` (`/extension`): the six reasons and, under "Only with the extension", its three extras, written on the sky (`Advantages`); installing is a card beside them (under them on a phone): the visitor's browser first among the tabs, the store button, then the steps. A visitor whose browser has no extension (a phone, Safari, Opera, Samsung Internet) gets `NoExtension`, pointing to `/make-home`.
- `MakeHomePage` (`/make-home`): the six reasons and the address to copy (`AddressField`, `HOME_ADDRESS` = `https://fnx.tools/?home=1`) on the sky; the steps for each browser are a card beside them, the visitor's browser first. A browser with no homepage setting (Safari on iPhone and iPad, Firefox and Edge on a phone) gets the one "Add to Home Screen" step, in Safari's words (`HOME_SCREEN_STEPS`); any other tab shows its own homepage steps.
- `StoreButton` reads `availableStoreLinks(STORE_LINKS)`; where no store link is published the button is disabled with a "Coming soon" badge.
- `browsers.ts`: the data (steps, reasons, extras, the kinds of browser) and `readVisitorBrowser`, from Fenix's `detectBrowser`.
- No video space: the videos come later.

Layout, wording and the Arabic come from the approved designs in `app/design/pages/` (dev-only, kept as they are): the extension's option B and the homepage page's option C.

Tests: `pages.test.tsx`, and the path checks in `src/app/App.test.tsx`.

## Words

`words/en.json`, `words/ar.json` (`pagesWords(language)`), every key prefixed `pages.`. The extension's three extras repeat in the welcome's last page (`welcome.finish.extension.tabs`, `.bookmarks`, `.install`) in the same words.

## Direct visits and offline

`public/.htaccess` rewrites exactly the two paths to `index.html`; `scripts/sw-runtime.js` answers a navigation to them from the saved `index.html`; `public/sitemap.xml` lists both. The preview server and any other static server need the same fallback for these two paths.
