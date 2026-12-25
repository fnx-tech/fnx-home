# welcome

The first-visit welcome: no dialog. A full-screen layer (`WelcomeFlow`) draws the visitor's own background with the question written on it and one card holding a Fenix `Wizard` of five pages. The window keeps one height on every page (the free height, at most 640 px from `md` up), so its top edge and its buttons stay put and a long page scrolls inside the card. Mounted by `HomePage` through `WelcomeGate`. While it is open `HomePage` leaves the Edit layout and Settings buttons, and the menu rows that open them, doing nothing.

1. **Welcome** ("Home for your internet"): `HomeSample`, a still picture of the homepage on its default sky, drawn from the real cards' own still faces.
2. **Language** (`LanguageChoice`, one card per language).
3. **Your tools**: `InterestPicker` (one toggle per kind of tool, starting from the kinds of the starred tools) and `ToolPicker` (the tools of those kinds, each with two lines of description, ticked where already starred).
4. **Make it yours** (`WhereToChange`): which button at the top of the page changes cards, layout, style and background.
5. **Open it every time** (`FinishChoices`, also drawn by the homepage offer): links to `/extension` (only where an extension is published for the visitor's browser, from `detectBrowser`; it lists the extension's three extras, in the words of that page) and `/make-home`. Here the two are equal columns, one column on a phone. The homepage comes first, with the filled button, until the store of the visitor's browser has a link in `platform/extension/storeLinks.ts` (`extensionInStore`); then the extension comes first.

## Rules

- **Later** and **Don't show again** are on pages 1 to 4. Later closes the welcome for this page view only and saves nothing, so it shows again on the next visit. Don't show again gives the recommended set (`platform/tools/recommended.ts`); a visitor who already has starred tools keeps them. It marks the welcome done.
- Finishing (**Start**) and **Don't show again** also count as "Not now" for the homepage offer (30 days), so the offer does not open right after the welcome; **Later** changes nothing.
- **Start** keeps the ticked tools of the chosen kinds. If none is ticked, the recommended set is kept instead: `tools.favorites` is never empty (`platform/tools/favorites.ts`).
- `welcome.done` (`true`, version 1) is kept when the welcome is finished or dismissed for good. The settings section "First-visit steps" (`WelcomeSettings`) removes it, so the welcome runs again from the visitor's current stars; nothing is lost.
- The homepage offer (`features/set-home`) waits for `welcome.done` (plan C8), so it never shows over the welcome, and the welcome's end pauses it for 30 days.
- The welcome is loaded only while it has not been done (`WelcomeGate` lazy-loads it), so a returning visitor downloads none of it (FT-N2).

## Recommended set

`platform/tools/recommended.ts` holds it (BentoPDF, Squoosh, IT Tools, Excalidraw: one well-known tool for each of documents, images, developers and diagrams); that file is the only place to change.

## Words

`words/en.json`, `words/ar.json` (`welcomeWords(language)`), including the section heading for the settings. The category names repeat the Tools card's, in the same Arabic.
