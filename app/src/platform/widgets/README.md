# widgets

What the homepage reads from outside about store widgets and the sealed frame. The contract is `contracts/widget-frame.md`.

## Parts

- `messages.json`: a pinned copy of `fnx-home-widgets/rulebook/messages.json`, the one source of the frame's message list and CSS variables. Do not edit it here; change the source and copy it. `shape.test.ts` fails when they differ, and skips that comparison when `../fnx-home-widgets` is absent.
- `store.schema.json`: a pinned copy of `fnx-home-widgets/rulebook/store.schema.json`, the one source of the `store.json` layout. Same rule as `messages.json`.
- `rules.json`: a pinned copy of `fnx-home-widgets/rulebook/rules.json`; `fileKeeper.ts` reads the download cap `limits.rawFileBytes` from it. Same rule as `messages.json`.
- `built-file.schema.json`: a pinned copy of `fnx-home-widgets/rulebook/built-file.schema.json`, the one source of the first line of a built widget file. Same rule as `messages.json`.
- `types.ts`: the shapes (`Store`, `StoreWidget`, `WidgetInfo`, the messages), `FRAME_MESSAGE` (the `type` texts) and `SETTINGS_LIMIT_BYTES` (64 KB).
- `shape.ts`: `readStore`, `readWidgetInfo`, `readWidgetMessage` (what a widget may say), `readHostMessage` (what the homepage may say), `isFromWindow` (the window check; never the origin) and `isWithinSettingsLimit`. Each takes anything and gives the value or null; none throws.
- `useKeptCode` (in `src/cards/store-widget/`) puts the shared React file into the frame's page for a widget whose info line says `"react": true`: it downloads `rules.sharedReact.name` from the store's address, checks it against `rules.sharedReact.sha256`, and keeps it with `fileKeeper.ts` under the id `shared-react` (so it works offline and a backup leaves it out). A failed check or no connection with no kept copy gives the same state as a widget file that cannot be loaded. `buildFrameDocument` writes it as its own script between the frame script and the widget's code. `readWidgetInfo` reads the optional boolean `react`; any other type refuses the info.
- `fixtures/store.json`: a widget with a Stable and a newer Beta, a Beta-only widget, a Stable-only widget, a widget withdrawn by version, one withdrawn whole and a collection.
- `shape.test.ts`: the fixture passes whole; each bad entry or message is dropped alone; the pinned copies match their sources.

## Rules the checks hold

- An unknown extra field in `store.json` or `widget.json` is ignored; in a frame message it drops the message.
- A bad list entry is dropped alone.
- The sender of a frame message is told by window, never by `event.origin` (it is `null` for every sealed frame).
- `frame-loader.js` makes WebRTC and nested frames (iframe, frame, object, embed) unavailable to a widget; each attempt is reported on the console for the store's load run, which refuses the widget. A nested frame is refused at every way to make one (element factories, markup setters and methods, `execCommand('insertHTML')`, an XSLT result); each argument is turned into text once and that text is checked and passed on. A MutationObserver started before the widget's code, on the document and on each shadow root made by `attachShadow`, removes a frame element that still appears and reports it. In Chromium a nested window is sealed off from the widget anyway, so these are a second lock, not the one that protects the widget's data.
- A widget can still move its own frame to another address: the browser has no rule against it. The store's load run detects it (`frameNavigated`) and refuses the widget; nothing stops it on the homepage.
