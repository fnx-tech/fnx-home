# announcements

Which announcements the From Fenix card shows (`contracts/server.md`, `GET /announcements`). The fetch itself is the server client's (`platform/server`); this folder decides what to show.

- `visible.ts`: `dayOf(now)` (the local day, `YYYY-MM-DD`), `isCurrent(item, today)` (ended items are hidden), `shownAnnouncements(items, language, today)` (the title and body in the page's language, English when it has none; pinned first, then newest) and `unseenIds(shown, seen)`.
- Test: `visible.test.ts`.
