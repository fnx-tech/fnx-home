import { discoverCards } from '../../platform/cards/discover';
import { type CardEntry, cardEntries } from '../../platform/cards/entries';
import type { Language } from '../../platform/language/languages';

const entries = new Map<Language, CardEntry[]>();

/** The card, or built-in copy, with this id, with its words in `language`; throws when the app has none, so a renamed card shows at once. */
export function entryOf(id: string, language: Language): CardEntry {
  let list = entries.get(language);
  if (!list) {
    list = cardEntries(discoverCards([language]), []);
    entries.set(language, list);
  }
  const found = list.find((entry) => entry.id === id);
  if (!found) throw new Error(`The app has no card "${id}".`);
  return found;
}
