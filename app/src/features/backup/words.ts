import { attachWords } from '../../platform/language/wordSource';
import type { WordList } from '../../platform/language/words';
import en from './words/en.json';

export type BackupWordKey = keyof typeof en;

const words = await attachWords(en, import.meta.glob<WordList>(['./words/*.json', '!./words/en.json'], { import: 'default' }));

/** The backup section's own words in `locale` (`ar...` for Arabic, else English); `{name}` in a word is replaced by `values.name`. */
export function backupWords(locale: string | undefined): (key: BackupWordKey, values?: Record<string, string>) => string {
  const list = words.get(locale?.startsWith('ar') ? 'ar' : 'en');
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), list[key] ?? en[key] ?? key);
}
