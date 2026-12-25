# The widget frame contract

What the store, a widget's info file and the sealed frame agree on. The app's side is `app/src/platform/widgets/` (`types.ts`, `shape.ts`); the widgets' side is the rulebook in `fnx-home-widgets/rulebook/`. A change here changes the checks and the fixture in the same commit.

## Where each part is defined

- The **list of frame messages** and the **CSS variables** have one source: `fnx-home-widgets/rulebook/messages.json`. This repo keeps a pinned copy, `app/src/platform/widgets/messages.json`; a test fails when the two differ (it skips cleanly when the widgets folder is absent, as on CI). To change a message, change the source, then copy it here.
- The **`widget.json` fields** come from `fnx-home-widgets/rulebook/widget.schema.json`. This file does not repeat their rules; `readWidgetInfo` checks them.
- The **`store.json` layout** has one source too: `fnx-home-widgets/rulebook/store.schema.json`, written by that repo's `scripts/lib/storejson.mjs`. This repo keeps a pinned copy, `app/src/platform/widgets/store.schema.json`, checked the same way as `messages.json`.

## `store.json`

Served as plain hosting at `https://fnx.tools/widgets/store.json`, read by the homepage from its own address. A widget's file is `https://fnx.tools/widgets/<file>` and its icon `https://fnx.tools/widgets/<icon>`, both named in the list. No page of ours runs there.

`{ storeVersion: 1, widgets[], withdraw[], collections[] }`

- Widget: `{ id, owner, beta, stable, versions[] }`.
  - `id`: lowercase letters, digits and hyphens, at most 40.
  - `owner`: the GitHub account that owns the widget's repository, 1 to 39 letters, digits and hyphens. A widget without a valid one is dropped.
  - `beta`: the newest version that is not withdrawn. Always present.
  - `stable`: the version `stable.json` lists, or `null`. A widget can be Stable at one version and Beta at a newer one at once.
  - `versions`: every version that is not withdrawn, oldest first, each `{ version, file, icon, sha256 }`.
  - A widget with no version left is not listed.
- Entry (`beta` and `stable`): `{ version, name: { en, ar }, author, sizes[], outside[], file, icon, sha256 }`.
  - `version`: three whole numbers joined by dots. `file`: `<id>/<version>.js`. `icon`: `<id>/<version>.svg`.
  - `sha256`: 64 lowercase hex characters, the fingerprint of the file.
  - `sizes`: one to three `{ w, h }`, whole cells, `w` 1 to 20, `h` at least 1, no size twice.
  - `outside`: every address the widget contacts, `{ address, reason, when }`; `address` is plain `https`, no wildcard; an empty list means none.
- Withdraw entry: `{ id, reason }` withdraws the widget, `{ id, version, reason }` withdraws one version. Homepages that hold it remove it.
- Collection: `{ id, name: { en, ar }, widgets: [id, ...] }`, shown in the Store tab. An id the store does not list is skipped.

Reading rules:

1. An unknown extra field is ignored.
2. English and Arabic names are always there; a missing one makes the entry invalid.
3. A list entry that fails its check is dropped alone; the rest of the list stays.
4. A file that is not a `storeVersion` 1 store or has no `widgets` list is refused whole.

## Messages

The frame's page is built by the homepage; the widget runs inside it. The message names, their fields and the CSS variables are in the pinned `messages.json`:

- Widget to frame: `fnx:ready`, `fnx:save` (the whole new settings object, at most 64 KB as JSON text).
- Frame to widget: `fnx:settings`, `fnx:size`, `fnx:language`, `fnx:theme`.

The homepage sends nothing else to the frame and accepts nothing else from it. A widget can ask for one thing only, "save my settings" (`fnx:save`). A size request, an address change, a navigation or any other kind is dropped. A message of a known kind with a field it does not list is dropped too.

## The frame is sealed

- The `<iframe>` has no `src`; its `srcdoc` is the page the homepage builds. Its `sandbox` is exactly `allow-scripts`: no `allow-same-origin`, no forms, no pop-ups, no top navigation.
- A sealed frame's origin is the text `null`, the same for every frame. So **every check is on the window, never on the origin**: the homepage accepts a message for a copy only when `event.source` is that copy's own `iframe.contentWindow`; the frame accepts a message only when `event.source` is `window.parent`. `event.origin` is never read.
- The frame's page holds two scripts, each with the frame's one random key: the frame's own script, then the widget's code. A widget whose first line says `"react": true` gets a third, between the two: the text of the shared React file (`react-19.3.js`), which sets `React` and `ReactDOM` for the widget. The homepage downloads that file itself, keeps it for offline use and checks it against `sharedReact.sha256` in `rules.json`; a file that fails the check is never put into a frame, and the widget shows the same message as a widget whose own file cannot be loaded. The frame never downloads it and its browser rule does not change. A widget without the field gets no such script.
- The homepage sends with the target `"*"` (a sealed frame has no address to name); what it sends is the widget's own and not secret from it.
- A widget's outside requests carry `Origin: null`; a service must allow that.
