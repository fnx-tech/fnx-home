import { type Direction, languageCatalog } from './words';

/** A language code: the name of a file in `app/src/words/`, such as `en`, `ar` or `fr`. */
export type LanguageCode = string;

/** The language the app is in: any code with a file in `app/src/words/`. English and Arabic are required (FT-W1). */
export type Language = LanguageCode;

/**
 * The entry of a `{ en, ar }` record for `language`; a language the record has no entry for shows English. This is how code that
 * holds its words or names in a record reads it now that a language can be any code (README, "Opening the type").
 */
export function inLanguage<T>(record: { readonly en: T } & Readonly<Record<string, T | undefined>>, language: Language): T {
  return record[language] ?? record.en;
}

export type { Direction };

/** Every language the app offers, found from the words folder: English, Arabic, then the others by code. */
export const LANGUAGES: readonly LanguageCode[] = languageCatalog.codes;

export const DEFAULT_LANGUAGE: Language = 'en';

/** True for a code the words folder has a file for. Typed as `Language` until the records keyed by it are opened (README, "Opening the type"). */
export function isLanguage(value: unknown): value is Language {
  return languageCatalog.isLanguage(value);
}

/** The direction the language's file names (`language.direction`); left to right while the file is not loaded. */
export function directionOf(language: LanguageCode): Direction {
  return languageCatalog.directionOf(language);
}

/** The first of the browser's preferred languages that the app offers (`ar-EG` counts as `ar`), else English. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const whole = tag.toLowerCase();
    if (LANGUAGES.includes(whole)) return whole;
    const base = whole.split('-')[0];
    if (base && LANGUAGES.includes(base)) return base;
  }
  return DEFAULT_LANGUAGE;
}
