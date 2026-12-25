# usage

Automatic usage counting (FT-D1, `docs/superpowers/specs/2026-12-22-usage-statistics.md`). It counts how the tools and the homepage are used, never who uses them.

## Use

- `usage` (`usage.ts`): the app's counting. `createUsage({ store?, client?, toolIds?, language?, random? })` builds one over fakes, for tests.
  - `toolOpened(id, from)`: `from` is `tools-card`, `tools-dialog`, `search` or `visitor-page`. An id that is not in the tools list is dropped.
  - `homeOpened(kind)`: `kind` is `visitor`, `normal`, `extension` or `home`. The interface language goes with it, as a request of its own so a language the server does not list cannot lose the opening.
  - `widgetAdded(name)`, `widgetRemoved(name)`: `name` is the widget's id from our own list. `widgetName(cardId, options, hostCardId)` gives it: a widget added by link or file is `outside`, never its own id or address.
  - `extensionInstalled()`: once per device (`privacy.extension`).
  - `setEnabled(on)`: off stops at once and deletes the visitor number; on makes a new one at the next event.
- `useUsage(store?)` (`useUsage.ts`): whether counting is on, live, for the settings switch.

## What is kept (device store, FT-T1)

| Key | Value |
|---|---|
| `privacy.usage` | `'yes'` or `'no'`; absent means unasked, which counts as on |
| `privacy.visitor` | 16 hexadecimal characters from `crypto.getRandomValues`, made at the first event |
| `privacy.extension` | `true` once the extension was counted |

`privacy.visitor` and `privacy.extension` are in `NEVER_EXPORTED_KEYS`: not in an export, not in a backup, not read from an imported file. The old keys `privacy.tally` and `privacy.reports` are removed when counting starts.

## The rules it keeps

- Counting is on without asking. Do Not Track and Global Privacy Control change nothing.
- Each event is sent at once to `POST /usage` (`contracts/server.md`) with `keepalive`. A failure is dropped silently; nothing is queued or retried.
- The built site sends to `https://fnx.tools/api/usage`. In development and tests `SERVER_BASE` is empty, the client calls nothing, and nothing is sent.
- The request holds the events and the visitor number only; the client sends no cookie and no referrer.
