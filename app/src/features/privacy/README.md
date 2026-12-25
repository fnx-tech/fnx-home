# privacy

The visitor's side of usage counting (FT-D1). The counting itself is `platform/usage`.

- `UsageSettings.tsx`: the settings section. A `Switch` that is on unless the visitor said no (off stops counting at once and deletes the visitor number; on makes a new one), and "What we count" in a `Collapsible`.
- Words: `words/en.json`, `words/ar.json` (`privacyWords`).
- `SettingsSheet` draws the section when `labels.usage` and `usage` are given; `HomePage` passes both.
- There is no question: counting is on without asking, and Do Not Track and Global Privacy Control change nothing.
