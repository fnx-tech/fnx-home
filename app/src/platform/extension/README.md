# extension (the page's side)

How the app talks to the browser extension (`extension/`, plan Task 16). The messages are fixed in `contracts/extension.md`; the extension's own code is `extension/src/`.

- `bridge.ts`: `extensionBridge` / `createExtensionBridge({ target?, helloTimeoutMs?, callTimeoutMs? })`. `hello()`, `permission()`, `requestPermission()`, `folders()`, `list(folderId)`; each gives `{ ok: true, data }` or `{ ok: false, reason }` (`no-extension`, `permission-needed`, `not-found`, `bad-request`, `failed`). It posts to its own origin and hears only answers from its own window and origin, with the request's id. Nobody answering for 1.5 seconds (`hello`) means no extension. An answer of the wrong shape is a failure, never data.
- `readiness.ts`: `BookmarkStatus` and `readiness(bridge)` (extension there? permission granted?).
- `useExtensionPresent.ts`: `useExtensionPresent(bridge?)` is `undefined` while `hello` is pending, then whether the extension answered; the homepage offer hides while it is there.
- `useBookmarkSites.ts`: `useBookmarkSites(folderId)` gives the status and the folder's bookmarks; read when the strip opens and again whenever the visitor comes back to the page (`useReturnCount.ts`: window focus or the tab becoming visible). `useBookmarkFolders(enabled)` lists the folders for the options.
- `storeLinks.ts`: the extension's store pages, **unset for now** (`STORE_LINKS`). Both the set-homepage section and the bookmark strip read them; a link shows only once set.

Read-only: nothing here can write a bookmark (the contract has no such message). Nothing is kept on the device: a bookmark strip asks again each time it opens: with no extension it shows the install notice, not a last-known list).
