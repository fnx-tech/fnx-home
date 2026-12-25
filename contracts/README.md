# contracts

What the parts of fnx-home agree on, one prose file per agreement. A change to one changes the code it names in the same commit.

- `card.md`: the card folder, `app/src/cards/<id>/`.
- `extension.md`: the messages between the page and the browser extension.
- `server.md`: the server's endpoints, one by one.
- `widget-frame.md`: what `store.json`, a widget's `widget.json` and the sealed frame's messages hold. Its message list is pinned in `app/src/platform/widgets/messages.json`, and the store's layout in `app/src/platform/widgets/store.schema.json`.
