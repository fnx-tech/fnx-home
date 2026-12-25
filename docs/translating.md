# Adding a language

A language is a file. Add `app/src/words/<code>.json`, and the app offers it in the language switcher: no code changes.

## The file

- The name is the language code: `fr.json`, `ckb.json`.
- The file is flat, like `en.json`: keys such as `layout.edit`, values are the text.
- It names itself with two keys:
  - `"language.name"`: the language's own name, as its speakers write it (`"Français"`).
  - `"language.direction"`: `"ltr"` or `"rtl"`. The page's direction follows this key.
- Write by meaning, not word for word: use the term a local institution would print on that screen.
- Keep numbers as the app writes them (Western digits).

## Missing keys

A file does not have to be complete. A key the language lacks shows in English, key by key, in the app's own words and in each card's words. A key English lacks shows as the key itself, so an unknown key is easy to spot.

English (`en.json`) and Arabic (`ar.json`) stay complete: the check `has every key in English and Arabic` fails when one lacks a key the other has.

## Cards

Each card has its own words in `app/src/cards/<card>/words/<code>.json`, with the same rule: the file for a new language is optional, and what it lacks shows in English. English and Arabic are required there (the card contract check).

## What loads

English is always loaded, as the fallback. The page opens by loading only the language the visitor uses; every other file is fetched when the visitor picks it (and the names of the extra languages when the switcher is shown).

## Try it

`npm run dev`, then pick the language in Settings. Run `npx vitest run src/platform/language` to check the loading rules.
