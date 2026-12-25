# The extension contract

What the page (the app on `https://fnx.tools`) and the browser extension (`extension/`) say to each other. The extension is thin (plan C7): it holds no app code, runs no remote code, and answers only the messages below. The app's side is `app/src/platform/extension/`; the extension's side is `extension/src/bridge.js`. A change here changes both in the same commit.

## The channel

- The page sends with `window.postMessage(message, window.location.origin)`. The extension's content script, which runs only on `https://fnx.tools/*`, listens on the same window and answers the same way, to the origin the message came from.
- The content script **ignores** a message unless all of these hold: it came from the page's own window (`event.source === window`), its origin is `https://fnx.tools`, and it is an object with `source: "fnx-page"`, `version: 1` and a text `id`. An ignored message gets no answer, not even an error.
- The page sends the extension nothing it does not need: no visitor data, no settings.
- The content script runs before the page's own scripts and sets the attribute `data-fnx-extension` on the page's `<html>`. The page reads it once to choose what `/` shows, without waiting for an answer.
- Every valid request has an answer, or none at all when no extension is installed. The page waits 1.5 seconds for the first answer (`hello`) and then treats the extension as not installed.

## Messages

Every request is `{ source: "fnx-page", version: 1, id, type, ...data }`. Every answer is `{ source: "fnx-extension", version: 1, id, type, ok, ...data }` with the request's `id` and `type`; on failure `ok` is false and `error` is one of the codes below.

| `type` | Request data | Answer data |
|---|---|---|
| `hello` | none | `extensionVersion` (text), `browser` (`"chrome"` or `"firefox"`) |
| `bookmarks.status` | none | `permission`: `"granted"` or `"not-granted"` |
| `bookmarks.request-permission` | none | `requested: true`. The extension opens its own small window with an "Allow bookmarks" button (a browser lets only an extension page ask for a permission, from a click); the page asks `bookmarks.status` again when the visitor comes back |
| `bookmarks.folders` | none | `folders`: a list of `{ id, title, path, count }`; `path` is the titles from the top, `count` the bookmarks directly in it. Folders with no bookmark directly in them are listed too |
| `bookmarks.list` | `folderId` (text) | `folder`: `{ id, title }`, `bookmarks`: a list of `{ id, title, url }`, at most 200 |

`bookmarks.list` gives the bookmarks directly in the folder (not in its sub-folders), in the folder's own order, and only addresses that start with `http://` or `https://`. Nothing is ever written to the visitor's bookmarks: the extension has no way to.

## Errors

- `permission-needed`: `bookmarks.folders` or `bookmarks.list` asked while the permission is not granted.
- `not-found`: `folderId` is not a folder.
- `bad-request`: a known `source` and `version` but an unknown `type`, or a `folderId` that is not 1 to 64 letters, digits, `-` or `_`.
- `failed`: the browser refused or the extension could not answer.

## What the extension is allowed

- Permissions: `bookmarks` as an **optional** permission, asked only through `bookmarks.request-permission`. Nothing else is requested. Firefox also lists the page address as a host permission so its content script can run (see `extension/README.md`).
- The new tab opens `https://fnx.tools/`; Firefox also sets the home page to it.
- No remote code, no network request of its own, no storage, no analytics.
