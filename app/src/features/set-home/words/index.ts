import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type SetHomeWord = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The set-as-homepage words in `language`; `{name}` in a word is replaced by `values.name`. */
export function setHomeWords(language: Language): (key: SetHomeWord, values?: Record<string, string>) => string {
  const list = words.get(language);
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
