import type { Language } from '../../../platform/language/languages';
import { attachWords } from '../../../platform/language/wordSource';
import type { WordList } from '../../../platform/language/words';
import en from './en.json';

export type GalleryWord = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./*.json', '!./en.json'], { import: 'default' }));

/** The gallery's own words in `language`. */
export function galleryWords(language: Language): (key: GalleryWord) => string {
  const list = words.get(language);
  return (key) => list[key] ?? en[key] ?? key;
}
