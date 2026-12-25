import { attachFolderWords } from '../language/wordSource';
import type { WordList } from '../language/words';
import { groupFolders } from './folders';
import type { CardFolder, CardSpec, CardWords } from './types';

/** Where card folders live, as `import.meta.glob` keys them from this file. */
export const CARDS_ROOT = '../../cards/';

const specs = import.meta.glob<CardSpec>('../../cards/*/card.tsx', { eager: true, import: 'card' });
const englishWords = import.meta.glob<CardWords>('../../cards/*/words/en.json', { eager: true, import: 'default' });
const otherWords = import.meta.glob<WordList>(['../../cards/*/words/*.json', '!../../cards/*/words/en.json'], { import: 'default' });
// English is always here; another language's card words are fetched when that language is chosen (the catalog loads them with the page's).
const words = await attachFolderWords(englishWords, otherWords);

/** Every folder under src/cards/ (FT-C2) with its English words and those of `languages`, which must be loaded; fixtures in src/platform/cards/fixtures/ are outside this glob. */
export function discoverCards(languages: readonly string[]): CardFolder[] {
  const own = Object.fromEntries(
    Object.entries(words.all()).filter(
      ([path]) => path.endsWith('/words/en.json') || languages.some((language) => path.endsWith(`/words/${language}.json`)),
    ),
  );
  return groupFolders(CARDS_ROOT, specs, own);
}
