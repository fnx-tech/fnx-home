# language

The app's current language, its own words, and the document's `lang` and `dir` (FT-W1). Languages are files: each `app/src/words/<code>.json` is one, found at build time (see `docs/translating.md`).
Cards keep their own words in their folders; this holds only the frame's words (`app/src/words/en.json`, `ar.json`: flat, same keys in both, keys `feature.subfeature.key`).

## Use

`const { language, direction, setLanguage, t } = useLanguage()` (`useLanguage.ts`):

- `language`: the saved choice (device store key `language`, version 1), else the first browser language the app offers (`ar-EG` counts as `ar`), else `en`.
- `direction`: the file's `language.direction`. The hook sets `lang` and `dir` on `<html>` whenever they change.
- `setLanguage(next)`: saves the choice once the language's words are loaded (at once when they already are); every `useLanguage` user follows.
- `t(key)`: the app's word; `key` is typed from `en.json`. A key the language lacks shows in English; a key English lacks shows as the key (W3b).

Call it once near the root and pass `language` and `t` down. In tests pass `{ store, preferred }` (store on the memory backend).

## How Fenix parts get the language

- `LanguageSwitcher`: `value={language}`, `onChange` checked with `isLanguage` then `setLanguage`, `languages={useLanguageOptions()}`, `locale={language}`.
- `CardGrid`: `language={language}`. Its chrome words (Edit layout, Done, Remove, Reset to default...) are built in for en and ar, so no `labels` are needed; the app's own `layout.*` words are for the frame's own buttons.
- `FenixAppProvider` takes no language; direction comes from `dir` on `<html>`, which the hook sets.
- Other parts (`SearchBar`, `Dialog`...) take `locale` where they have built-in words.

## Languages as files

- `words.ts`: `createLanguageCatalog(loaders)` (tests pass fake loaders) and `languageCatalog`, built from `import.meta.glob` over `words/*.json`. English is bundled and always loaded; every other file is its own chunk, imported by `load(code)` only when asked. `wordFor`, `directionOf` and `nameOf` read what is loaded.
- `main.tsx` calls `loadCurrentLanguage()` before the first render, so the page opens in its language and no other.
- `useLanguageOptions()`: the list for `LanguageSwitcher`; English and Arabic carry no label (Fenix names them), the others show their `language.name` once fetched.
- `wordSource.ts`: the words that sit beside their code (cards, features, looks, engines). English is bundled with the code; every other language is its own chunk. `attachWords(en, glob)` (one folder) and `attachFolderWords` (cards, engines) attach them to the catalog, so `languageCatalog.load(code)` and `isLoaded(code)` cover them too: a language switch loads the frame's and all attached words, then re-renders, and the old words stay until then. Use the attach call with a top-level `await`: a module that loads late (a lazy section) then opens with the current language's words. A key a language lacks shows in English.
- Tests (`test-setup.ts`) load Arabic before running; modules imported after that load their Arabic with them, as a page opened in Arabic has.

### Opening the type

`Language` is `LanguageCode`, a string: any code with a file in `app/src/words/`. English and Arabic stay required. Code that holds a record `{ en, ar }` (the background and brand words, `ListedVideos`, the gallery, set-home and welcome words, city names) reads it with `inLanguage(record, language)` (`languages.ts`), which gives English for a language the record lacks. Card words are found per language (`groupFolders` takes every `words/<code>.json`) and fall back to English key by key (`wordOf`, the gallery). The clock formats dates in English for any language but Arabic (Fenix's formatters know those two). `HomePage` builds the switcher list with `useLanguageOptions()`. The `home/thirdLanguage.test.tsx` fixture shows a third language end to end.

## Parts

`languages.ts` (codes, direction, browser pick) · `words.ts` (catalog, `wordFor`, `WordKey`) · `useLanguage.ts` · `useLanguageOptions.ts` · `language.test.ts`.
