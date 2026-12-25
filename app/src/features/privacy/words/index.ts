import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type PrivacyWord = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The usage-counting words in `language`; `{name}` in a word is replaced by `values.name`. */
export function privacyWords(language: Language): (key: PrivacyWord, values?: Record<string, string>) => string {
  const list = words.get(language);
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
