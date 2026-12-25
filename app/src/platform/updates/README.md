# updates

The saved copy of the app and the check for a new version (plan C6, D10). With the copy saved, the page opens with no connection after one visit.

## The saved copy: `dist/sw.js`

- Made at build time by `app/scripts/build-sw.mjs` (no dependency, no download), called by the `fnx-service-worker` plugin in `app/vite.config.ts` once the bundle is on disk, so every `vite build` (and `npm run build`) writes it. `node scripts/build-sw.mjs` also does, on its own, for an existing `dist/`.
- The script lists every built file (not source maps), finds what `index.html` loads to open, and writes two lists in front of `scripts/sw-runtime.js`:
  - `CORE`: the page and what it needs to open. Saved when the copy installs.
  - `LISTED`: every file of the build, hashed ones included. A listed file that is not in `CORE` (another style, a background engine, a card's parts) is saved the first time it is used, so a visit downloads nothing it did not need (FT-N2).
- The cache is named `fnx-app-<version>`; the version is a hash of every listed file, so any change of the build is a new version. Activation deletes only older `fnx-app-` caches.
- It answers only the app's own pages (`/`, `/index.html`; a link to `/bentopdf/` or any other tool on the site is never touched) and listed files. Our server's answers, other addresses and anything not GET go to the network untouched and are never saved. The file holds paths on our own site and no outside address.
- It never takes over by itself: a new version waits until the visitor asks (below).

## The check: `swUpdates.ts`, `useUpdateCheck.ts`, `UpdatePrompt.tsx`

- `UpdatePrompt` (mount it once; `HomePage` does) registers `/sw.js` in production builds only, looks for a new version on opening and every 6 hours (`CHECK_EVERY_MS`), and shows Fenix's `UpdateAvailablePrompt` while a new version waits. It does nothing where there is no service worker.
- A worker installing for the first time is not an update.
- Reload sends `SKIP_WAITING` to the waiting worker and reloads the page once it has taken over.
- A lazy file that is gone (404 or 410 from our site) makes `reloadForMissingFile` (`platform/cards/reloadOnce.ts`) ask for an update check, send `SKIP_WAITING` to the waiting or just installed worker and reload on `controllerchange`, or reload anyway after `TAKE_OVER_MS`. With no worker it reloads at once.
- Tests: `sw.test.ts` (the lists, the generated file, the worker run against a fake world) and `updates.test.tsx` (watching, the checks, the prompt).

## Not covered

The offline open is checked in a browser (the review), not here.
