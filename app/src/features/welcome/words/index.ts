import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type WelcomeWord = keyof typeof en;
export type WelcomeT = (key: WelcomeWord, values?: Record<string, string>) => string;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The first-visit words in `language`; `{name}` in a word is replaced by `values.name`. */
export function welcomeWords(language: Language): WelcomeT {
  const list = words.get(language);
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
