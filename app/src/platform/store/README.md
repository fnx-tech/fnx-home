# store

The one place the app keeps data on the device (FT-T1). Nothing else touches `localStorage`.
It holds the language, the look (style, dark and light mode, brand colours, background), the visitor's place, the grid layouts and copies, each card's options and surface, and each card's last fetched data with the time it was fetched.

## Use

- `deviceStore` (`appDeviceStore.ts`): the app's store. Methods: `read(key, { version, upgrade? })`, `readEntry(...)` (adds `savedAt`), `write(key, value, version)`, `remove(key)`, `subscribe(key, listener)`.
- `useStoredValue(key, { version, upgrade? })` (`useStoredValue.ts`): for components. Returns `{ value, savedAt, setValue, removeValue }`; re-renders on a change here or in another tab. `setValue` takes a value or a function of the current one.
- Keys are `<area>.<name>`. Storage adds the `fnx:` prefix; callers never write it. The keys in use:
  - `language`, `sky` (the sky choice).
  - `look.style`, `look.mode`, `look.brand-overrides`, `look.background`: the page's look.
  - `place.location`: the location the weather and prayer times cards share.
  - `grid.homes`: the layouts; `grid.copies`: the copies the visitor made of cards that allow them; `grid.density`: the space between squares and the square size, in px (`{ gap, size }`, version 1).
  - `card.<id>.options`: the options of a card or copy; `card.<id>.surface`: its surface (transparent or a colour; nothing stored means default). `<id>` is the card's or copy's id.
  - `card.<id>.<name>` for a card's own data, for example `card.weather.data`.
  - `tools.favorites` (starred tool ids, never empty), `welcome.done` (the first-visit step was finished or skipped), `home.offer` (the homepage offer: `hiddenUntil` for "Not now", `done`, `homepage` when the app was opened at `?home=1`).
  - `widgets.store` (the last good `store.json`, version 1), `widgets.checked` (`{ day, failed }`: the day of the last update check and the widget versions whose newer file failed its check, version 1), `widgets.files` (`{ "<id>@<version>": "<file id>" }`: which kept file holds which store widget version, version 1). The code is in `../widgets/`.
- A card keeps its last answer as one value `{ data, ... }`; `savedAt` is the time it was fetched (FT-C6).
- `write` returns false when the value could not be kept on the device (storage full or blocked). The value is still read back until the page closes. Nothing here throws into the UI.

## File area

- `fileArea.ts`: Blobs the visitor picked (a background picture or video) kept in IndexedDB: one database `fnx-files`, one object store `files`. It is the only code that touches IndexedDB for files (`folderArea.ts` keeps its own small database for folders).
- `putFile(blob)` returns an id; `getFileUrl(id)` returns an object URL (the caller revokes it) or undefined; `removeFile(id)` deletes it. All three are async and reject when the browser refuses.
- A store widget's file is kept here too (`widgets.files` names it); a backup leaves those files out, because the store downloads them again. A private widget's file is a picked file like any other.
- A stored value that points at a file keeps the id, never the Blob. Clearing the site data removes the files.
- `fileArea.test.ts` runs on `fake-indexeddb` (a dev dependency, only for this test).

## Folder area

A folder of pictures the visitor chose, for backgrounds that show many pictures (Slideshow, Mosaic). The visitor gets both ways.

- `folderArea.ts`: one database `fnx-folders`, one object store `folders`, one record per folder. A record is either a remembered folder (`kind: 'handle'`: the directory handle from `showDirectoryPicker`, Chrome and Edge) or copied pictures (`kind: 'copied'`: ids in the file area).
- `pickFolder()` opens the browser's folder picker and remembers the folder; `pickFolder({ files })` takes the files of a `webkitdirectory` input, downscales each to at most 2560 px on the longest side (WebP at 0.85, JPEG where WebP is not offered) and copies them into the file area. Both never reject and return a `PickResult`: `{ status: 'picked', folder: { id, kind, name, count } }`, or `cancelled` (the visitor closed the picker), `denied` (the browser refused), `empty` (no jpg, png, webp or avif) or `failed` (storage full or blocked). A failed copy removes the copies it already stored; the old folder is never touched. `FolderPicker` hands the new folder over first and removes the old one after, and shows its own line for each result. `canRememberFolder()` says which way the browser offers.
- `listFolderImages(id)` returns object URLs in name order (the caller revokes them); a remembered folder is read again each time, so new pictures show up. It rejects with `FolderAccessError` (`reason: 'permission'` when the browser needs the visitor to allow access again, `'missing'` when the folder is gone). `requestFolderAccess(id)` asks again, must run in a click, and returns `'granted' | 'denied' | 'failed'` without rejecting; `hasFolderAccess(id)` and `getFolderInfo(id)` answer without asking. `removeFolder(id)` forgets the folder and deletes its copies (it rejects and keeps the record when a copy cannot be deleted, so a retry finishes).
- `useFolderImages.ts`: `useFolderImages(id)` keeps the URLs (state `none | loading | ready | needs-permission | missing | failed`), lists again once access is granted, and revokes them when the folder changes or on unmount.
- `folderAreaPicker.tsx`: `FolderPicker`, the Fenix `Button` or `FileInput` (with `webkitdirectory`) plus the "Allow access to the folder" button, with the labels given by the engine.
- A stored value keeps the folder `{ id, name, count }`, never the handle or the pictures.
- `folderArea.test.ts` runs on `fake-indexeddb` with a mocked directory API, canvas and `createImageBitmap`.

## Snapshot

`snapshot.ts` turns everything the store keeps into one file and back (export and import, later the cloud backup).

- `exportSnapshot({ includeFiles, includePrivate })` returns `{ snapshot, text, bytes, overLimit }`: every `fnx:` value with its version and time, with `includeFiles` the file area's files (base64) and the copied folders, and always a list of remembered folders (the browser's handle cannot leave the device, so the visitor picks them again). `PRIVATE_KEYS` (`place.location`) are left out unless `includePrivate`; `NEVER_EXPORTED_KEYS` (`grid.copy-count`, the numbers already given to card copies on this device; `backup.token`, the random visitor number `privacy.visitor`, `privacy.extension`, and the cards' fetched answers `FETCHED_ANSWER_KEYS`: `card.internet-view.data`, `card.weather.data`, `card.prices.data`, `card.from-fenix.data`) never go in, and are dropped from an imported file too. `BACKUP_LIMIT` is 25 MB.
- `readSnapshot(file)` validates a file (or its text) and lists what would change per key (`added`, `changed`, `same`); a bad file gives `{ ok: false, reason }` and changes nothing.
- `restoreSnapshot(snapshot, { rules? })` puts files and folders back, then each value as written; the reader of each key applies its own version rules on the next read (older goes through its `upgrade`, newer stays untouched). `rules` (key to `{ version, upgrade }`) upgrades at restore time; a key that cannot be brought up to date is left out and listed in `dropped`. Values the snapshot lacks stay on the device.
- The store gained `keys()`, `readRaw(key)` and `writeRaw(key, raw)`, the backend `keys()`, the file area `listFileIds`, `getFileBlob`, `putFileAs`, and the folder area `listFolders`, `putCopiedFolder`, for this.

## Version and upgrade rule

Every value is saved with the version of its shape, and every read names the version it expects.

- Same version: the value is returned.
- Older version: if the caller gives `upgrade(old, fromVersion)`, its result is returned; if none is given, or it throws, the value is dropped (read as undefined).
- Newer version (an older page opened after an update): read as undefined and left in place for the newer code.
- Text that is not a store value reads as undefined.
- Reads never write. A dropped or upgraded value is replaced by the next `write`, which saves under the new version.
- A change of shape bumps the version in the one place that names the key; upgrade functions take `fromVersion` so one function can step through several versions.

## Parts

- `DeviceStore.ts`, `StorageBackend.ts`: the interfaces.
- `createDeviceStore.ts`: the store over any `StorageBackend`.
- `createBrowserBackend.ts`: `localStorage`, `fnx:` prefix, session-only fallback when storage is full or blocked, `storage` event for other tabs.
- `createMemoryBackend.ts`: in-memory backend for tests; `changeExternally` imitates another tab.
- `runDeviceStoreSuite.ts`: the shared tests; `store.test.ts` runs them on both backends.

In a test, build `createDeviceStore(createMemoryBackend())` and pass it to the code under test (to `useStoredValue` as `store`).
