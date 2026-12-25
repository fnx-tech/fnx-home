import type { Language } from '../../platform/language/languages';
import { attachFolderWords } from '../../platform/language/wordSource';
import type { WordList } from '../../platform/language/words';
import type { BackgroundEngine, EngineWords } from './backgroundEngine';

/** Where engine folders live, as `import.meta.glob` keys them from this file. */
const ENGINES_ROOT = './engines/';

const specs = import.meta.glob<BackgroundEngine<unknown>>('./engines/*/engine.tsx', { eager: true, import: 'engine' });
const englishFiles = import.meta.glob<WordList>('./engines/*/words/en.json', { eager: true, import: 'default' });
const otherFiles = import.meta.glob<WordList>(['./engines/*/words/*.json', '!./engines/*/words/en.json'], { import: 'default' });
// The engines' words in the language the page is in; the other language arrives when it is chosen (the catalog loads it).
const wordFiles = await attachFolderWords(englishFiles, otherFiles);

/** The engine every visitor starts with, and the one shown when the saved engine's folder is gone. */
export const DEFAULT_ENGINE = 'day-night';

const folderOf = (path: string) => path.slice(ENGINES_ROOT.length).split('/')[0] ?? '';

/** Every engine folder under engines/, by each engine's `order` (then id); a folder whose engine.tsx has no `engine` is left out. */
export const BACKGROUND_ENGINES: readonly BackgroundEngine<unknown>[] = Object.entries(specs)
  .filter(([path, engine]) => engine !== undefined && engine.id === folderOf(path))
  .map(([, engine]) => engine)
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

export function findEngine(id: string): BackgroundEngine<unknown> | undefined {
  return BACKGROUND_ENGINES.find((engine) => engine.id === id);
}

/** The engine's own words in a language, falling back to English and then to the key. */
export function engineWords(id: string, language: Language): EngineWords {
  const files = wordFiles.all();
  const own = files[`${ENGINES_ROOT}${id}/words/${language}.json`] ?? {};
  const english = files[`${ENGINES_ROOT}${id}/words/en.json`] ?? {};
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), own[key] ?? english[key] ?? key);
}
