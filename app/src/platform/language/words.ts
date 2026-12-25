import en from '../../words/en.json';
import type { WordSource } from './wordSource';

/** Every key of the app's own words, from English, which is complete and always loaded. */
export type WordKey = keyof typeof en;

export type WordList = Readonly<Record<string, string>>;
export type Direction = 'ltr' | 'rtl';

/** The code of the language every other falls back to, key by key. */
export const FALLBACK_LANGUAGE = 'en';

const NAME_KEY = 'language.name';
const DIRECTION_KEY = 'language.direction';

export interface LanguageCatalog {
  /** English first, Arabic next, then every other file in the words folder in code order. */
  codes: readonly string[];
  isLanguage: (value: unknown) => value is string;
  /**
   * Loads a language's words, the frame's and those of every attached source. Resolves at once when they are loaded; rejects when a
   * file cannot be read.
   */
  load: (code: string) => Promise<void>;
  /**
   * Loads only the language's own file, so its name can be listed. Leaves the language asked for last alone and brings in no attached
   * source's words.
   */
  loadName: (code: string) => Promise<void>;
  /** True when the frame's words and those of every attached source are loaded. */
  isLoaded: (code: string) => boolean;
  /**
   * Adds words that sit beside the code that uses them (a card's, a feature's). Resolves once they are loaded for the language
   * asked for last, so a module that loads late (a lazy section) can wait for them and never show English first.
   */
  attach: (source: WordSource) => Promise<void>;
  /** The word for `key`; a key the language lacks comes from English, and one English lacks shows as itself (UI-W3b). */
  wordFor: (code: string, key: WordKey) => string;
  /** `rtl` or `ltr` as the language's file says; `ltr` while it is not loaded. */
  directionOf: (code: string) => Direction;
  /** The language's own name from its file, or undefined while it is not loaded. */
  nameOf: (code: string) => string | undefined;
}

/**
 * The languages found in the words folder. `loaders` maps a language code to the function that imports its file (English is not in
 * it: it is bundled and always loaded). Only a language that is asked for is imported.
 */
export function createLanguageCatalog(loaders: Readonly<Record<string, () => Promise<WordList>>>, english: WordList = en): LanguageCatalog {
  const loaded = new Map<string, WordList>([[FALLBACK_LANGUAGE, english]]);
  const pending = new Map<string, Promise<void>>();
  const sources: WordSource[] = [];
  let wanted: string | undefined;
  const others = Object.keys(loaders).filter((code) => code !== FALLBACK_LANGUAGE);
  const rank = (code: string) => (code === 'ar' ? 0 : 1);
  const codes = [FALLBACK_LANGUAGE, ...others.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))];

  function loadOwn(code: string): Promise<void> {
    if (loaded.has(code)) return Promise.resolve();
    const loader = loaders[code];
    if (!loader) return Promise.reject(new Error(`There is no words file for the language "${code}".`));
    let started = pending.get(code);
    if (!started) {
      started = loader().then(
        (words) => {
          loaded.set(code, words);
          pending.delete(code);
        },
        (error: unknown) => {
          // A failed load can be tried again.
          pending.delete(code);
          throw error;
        },
      );
      pending.set(code, started);
    }
    return started;
  }

  function load(code: string): Promise<void> {
    wanted = code;
    return Promise.all([loadOwn(code), ...sources.map((source) => source.load(code))]).then(() => undefined);
  }

  return {
    codes,
    isLanguage: (value): value is string => typeof value === 'string' && codes.includes(value),
    load,
    loadName: loadOwn,
    isLoaded: (code) => loaded.has(code) && sources.every((source) => source.isLoaded(code)),
    attach: (source) => {
      sources.push(source);
      // Words that cannot be fetched leave this part in English rather than failing the module that waits.
      return wanted === undefined ? Promise.resolve() : source.load(wanted).catch(() => undefined);
    },
    wordFor: (code, key) => loaded.get(code)?.[key] ?? english[key] ?? key,
    directionOf: (code) => (loaded.get(code)?.[DIRECTION_KEY] === 'rtl' ? 'rtl' : 'ltr'),
    nameOf: (code) => loaded.get(code)?.[NAME_KEY],
  };
}

// Vite finds every words file at build time; each language other than English becomes its own file, fetched when it is chosen.
const files = import.meta.glob<WordList>(['../../words/*.json', '!../../words/en.json'], { import: 'default' });
const loaders: Record<string, () => Promise<WordList>> = {};
for (const [path, importFile] of Object.entries(files)) {
  const code = /\/([^/]+)\.json$/.exec(path)?.[1];
  if (code) loaders[code] = importFile;
}

/** The app's languages, found from the files in `app/src/words/`. */
export const languageCatalog = createLanguageCatalog(loaders);

/** The app's word for `key` in `language`; a missing key falls back to English (UI-W3b). */
export function wordFor(language: string, key: WordKey): string {
  return languageCatalog.wordFor(language, key);
}
