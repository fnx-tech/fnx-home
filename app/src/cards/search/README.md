# search

The search card: one box that lists our matching tools first and searches the web with the chosen provider.

- Size: free width 4 to 20 squares, one row tall (starts at 12).
- Providers (`providers.ts`, 15): Google, Bing, DuckDuckGo, Brave, Yahoo, Yandex, Ecosia, Startpage, Qwant, Baidu, Perplexity, ChatGPT, YouTube, Wikipedia (en or ar site by the page language), Google Scholar. Each one's query parameter: `q` (most), `p` (Yahoo), `text` (Yandex), `query` (Startpage), `wd` (Baidu), `search_query` (YouTube), `search` (Wikipedia). The active one is kept on the device under `card.search.provider`; an active engine that is not offered falls back to the first offered.
- Which engines the picker offers: `options.shown` (`options.ts`, version 1 with `upgradeOptions`), default Google, Bing, DuckDuckGo, Brave, Perplexity, ChatGPT, YouTube, Wikipedia. Never empty; the active engine and the last ticked one can't be unticked. Set only in the checklist in the card's options sheet (`OptionsPart.tsx`, Fenix `Checkbox`), which writes the card's own options entry (`card.<id>.options`). The provider menu lists just the ticked engines as a radio list, with a last item "Choose providers…" that calls `box.openOptions` (hidden when it is undefined, as in the gallery preview).
- Typing lists up to 4 tools from `src/platform/tools` (`matchTools`), each a link to the tool's path, named in the current language. Arrow keys move through them, Escape closes the list. Enter opens the highlighted tool; with none highlighted it searches the web in the same tab with the words encoded.
- Under the typed words the card says how to search the web: "Press Enter to search the web · Google" with a mouse, "Search the web with Google" on a touch screen (`card.search.touch`; the CSS `pointer-coarse:` query picks which of the two lines shows, as elsewhere in the app). The engine's name is the chosen one.
- Outside addresses: one per engine origin (and `ar.wikipedia.org`), declared in `card.tsx`. Each is opened only when the visitor searches with that engine (the page navigates there); the card calls none when it opens, and loads no icon from outside (FT-N1).
- Icons: local files in `public/favicons/` (`SOURCES.md` there lists where each came from). Yahoo, Yandex, Ecosia, Qwant and Baidu were fetched once with curl from `/favicon.ico` of search.yahoo.com, yandex.com, www.ecosia.org, www.qwant.com and www.baidu.com (all 64 px or smaller).
- Parts: Fenix `SearchBar` (the 8-square card uses its 36 px field, or the 32 px one in a box shorter than the 46 px bar around it; the bar's own height, 42 px with the 32 px field, is Fenix's: a 40 px cell stays 2 px short), with a `DropdownMenu` (radio list of the shown engines, then "Choose providers…") for the provider in its filter slot. The picker steps aside (not drawn, nor the bar's rule before it) in a box of 10rem or less, and wherever the field cannot show its placeholder whole (`usePickerAside`, measured, since a style's bracketed picker is wider than another's); it returns once the bar has grown by what the placeholder lacked.
- The list is drawn over the page just below the card, so the card's container must not clip it.
- Tests: `search.test.tsx` (the page navigation is replaced by a mock; the store runs on the memory backend): every address, the menu (radios only, "Choose providers…"), the options checklist, the options upgrade.

## Right-click menu

The engines the picker offers, as a radio list; a pick is stored at `card.search.provider`, the entry the card itself reads.
(`menu.ts`; the page's menu draws it between the common rows, FT-U2. Tests: `src/features/context-menu/cardMenus.test.ts`.)
