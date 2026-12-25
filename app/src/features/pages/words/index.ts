import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type PagesWord = keyof typeof en;
export type PagesT = (key: PagesWord, values?: Record<string, string>) => string;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The words of the extension and homepage pages in `language`; `{name}` in a word is replaced by `values.name`. */
export function pagesWords(language: Language): PagesT {
  const list = words.get(language);
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
