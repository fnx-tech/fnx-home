import type { Language } from '../../language/languages';
import { attachWords } from '../../language/wordSource';
import type { WordList } from '../../language/words';
import en from './en.json';

export type WidgetFilesWord = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The words for why a widget file was not kept, in `language`. */
export function widgetFilesWords(language: Language): (key: WidgetFilesWord) => string {
  const list = words.get(language);
  return (key) => list[key] ?? en[key] ?? key;
}
