# platform

Shared services; the only code that touches the outside: storage on the device, network, counting, updates, location, time, words, and the card API.
Cards and features use it; it imports nothing from them.

- `store/`: the device store, its file and folder areas, and snapshots (FT-T1, FT-D2).
- `cards/`: the card API, discovery, options, copies and the contract check (FT-C).
- `language/`: the language, its words, languages as files (FT-W4).
- `server/`: the one client for our server (FT-S1). `extension/`: the page's side of the browser extension (FT-S2).
- `usage/`: automatic counting of tool opens, widgets and homepage opens (FT-D1). `updates/`: the saved copy and the update check (FT-D3).
- `places/`: cities, geocoding and the visitor's location. `tools/`: the tools list and favourites. `announcements/`, `visitor/`, `sky/` and `time/`: small helpers for the cards that use them.
