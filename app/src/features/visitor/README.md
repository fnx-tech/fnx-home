# visitor

`StartPage` is what `/` shows. The visitor page appears only when all three hold: the extension has not marked the page (`isMarkedByExtension`, read once; the extension sets the mark before the page's scripts run, so nothing is asked and nothing waits), the page was never opened at `?home=1` and the offer state does not hold `homepage` (`set-home/offerState.ts`), and the visitor has not arranged a page (`arranged.ts`: a saved layout that differs from the default, or `welcome.done`). Any other case is the full home. The page's own code is loaded on demand, so each visitor downloads only the page they see; until it arrives a hidden `h1` stands in for the title.

- `VisitorPage`: the same background and frame as the home page (a screen-high column, the footer strip under it). A top row holds the name, the clock (2x2) and the weather (4x2) on their Default surface at their home sizes, and the edit pencil and the settings button. Under it come the search, the invitation card and the tools. The settings sheet (loaded on first open) holds language, mode, the usage choice and About. An update prompt can appear.
- `ToolsSection`: every tool open on the page, in the tools dialog's own browser (search, categories, two columns), in a card that takes the height the page leaves it from the md screen up, never under 20rem.
- `useColumn`: the squares of the home grid at its default density, so the widgets keep their home sizes; 12 squares across where they fit, else 6.
- `EditPopover`: the pencil opens a panel that says editing comes from the extension or from setting the homepage, with both buttons (`InviteButtons`: "Make this my homepage" and the extension page; the extension comes first only once a store link exists for the visitor's browser).
- `InviteCard`: the invitation, closed by its X for 30 days (`visitor.invite`, the same state as the home offer's "Not now", `set-home/offerState.ts`).
- Nothing on the page can be moved, resized or removed.
- It counts one `usage.homeOpened('visitor')` per open.
- Test: `npx vitest run src/features/visitor`.
