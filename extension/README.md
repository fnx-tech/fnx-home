# extension

The thin browser extension (plan C7, Task 11): it opens fnx.tools in the new tab, and answers the page's messages about bookmarks. It holds no app code, runs no remote code and makes no network request. The messages are fixed in `contracts/extension.md`; the page's side is `app/src/platform/extension/`.

## What is here

- `manifest.chrome.json`, `manifest.firefox.json`: Manifest V3, one per browser (Chrome and Edge take the Chrome one). The pack script writes the right one as `manifest.json`.
- `src/newtab.html`, `newtab.js`: the new tab, which goes to `https://fnx.tools/` (the page loads from its saved copy when offline).
- `src/bridge.js`: the message handler (a classic script that sets `globalThis.fnxBridge`). It ignores any message that is not from the page's own window, from `https://fnx.tools`, with `source: "fnx-page"`, `version: 1` and an `id`. `content.js` installs it on the page and sets the mark `data-fnx-extension` on `<html>`.
- `src/background.js` + `src/bookmarks.js`: the only code that reaches the bookmarks (a service worker in Chrome, an event page in Firefox); `bookmarks.js` turns the bookmark tree into the contract's shapes.
- `src/allow.html`, `allow.js`: the small window where the visitor clicks "Allow bookmarks" (a browser lets only an extension page ask, from a click).
- `_locales/en`, `_locales/ar`: the extension's few words, Arabic by meaning.
- `scripts/pack.mjs`: `node extension/scripts/pack.mjs [chrome|firefox] [--out <folder>]` writes `dist/<browser>/` (to load unpacked) and `dist/fnx-tools-<browser>-<version>.zip` (to submit). No dependency. `dist/` is never committed.
- Tests: `app/tests/extension.test.ts` (handler, bookmark shapes, manifests).

## Permissions, and why

| Permission | Browser | Why |
|---|---|---|
| `bookmarks` (**optional**) | both | Read the bookmarks in the folder a visitor picks for a favorites strip. Asked only when the visitor clicks "Allow bookmarks"; without it the extension reads nothing. It can only read: no code here writes, moves or deletes a bookmark. |
| `https://fnx.tools/*` (content script match) | both | The content script runs only on the app's own page, to answer its messages. |
| host permission `https://fnx.tools/*` | Firefox only | Firefox needs the page address granted for its content script to run. It reads nothing else. |
| `chrome_url_overrides.newtab` | both | The new tab opens fnx.tools. |
| `chrome_settings_overrides.homepage` | Firefox only | Sets the home page to fnx.tools. |

No `tabs`, `history`, `storage`, `cookies`, `webRequest` or `<all_urls>`. The extension pages' CSP is `script-src 'self'`.

## Notes

- Chrome: the manifest has **no** home-page override. Chrome lets an extension set it only through `chrome_settings_overrides`, which the Web Store treats as a settings change needing its own disclosure. Adding it is one line: `"chrome_settings_overrides": { "homepage": "https://fnx.tools/" }`.
- The page address is production only (`https://fnx.tools`). To test against a local server, add its origin to `PAGE_ORIGINS` in `src/bridge.js` and to `matches` in the manifest, in a build that is never submitted.
- The Firefox id is `extension@fnx.tools` and the version is `0.1.0` in both manifests; the owner picks the real id when the add-on is created.
- The icons (`src/icons/icon16|32|48|128.png`) are the site's Fenix flame mark, made from `app/public/icon.svg` with `npx @resvg/resvg-js-cli --fit-width <size> app/public/icon.svg extension/src/icons/icon<size>.png`; the pack script takes everything under `src/`, so they ship as `icons/…`.
- Arabic words say "الإشارات المرجعية" for bookmarks (Chrome's term); Firefox's Arabic uses "العلامات". "الإشارات المرجعية" reads most natural to both.
- Submitting to the stores is the owner's (plan: not built).
