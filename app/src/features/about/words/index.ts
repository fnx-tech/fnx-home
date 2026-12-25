import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type AboutWord = keyof typeof en;
export type AboutT = (key: AboutWord, values?: Record<string, string>) => string;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The words of the About page in `language`; `{name}` in a word is replaced by `values.name`. */
export function aboutWords(language: Language): AboutT {
  const list = words.get(language);
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
