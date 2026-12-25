import type { Language } from '../../platform/language/languages';
import { attachWords } from '../../platform/language/wordSource';
import type { WordList } from '../../platform/language/words';
import en from './words/en.json';

export type BackgroundWord = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./words/*.json', '!./words/en.json'], { import: 'default' }));

/** The background words in a language; `{name}` in a word is replaced by `values.name`. */
export function backgroundWords(language: Language) {
  const list = words.get(language);
  return (key: BackgroundWord, values: Record<string, string> = {}): string =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key]);
}
