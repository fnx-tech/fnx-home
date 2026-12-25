import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { activeProvider, readOptions, type SearchOptions, shownProviders } from './options';

/** Where the engine in use is kept; SearchCard reads and writes the same entry. */
const PROVIDER_KEY = 'card.search.provider';
const PROVIDER_VERSION = 1;

/** The search card's row in its right-click menu: the engines it offers, the one in use ticked. */
export function searchMenu(box: CardMenuBox<SearchOptions>, tools: CardMenuTools<SearchOptions>): CardMenuItem[] {
  const options = readOptions(box.options);
  const active = activeProvider(options, tools.store.read<string>(PROVIDER_KEY, { version: PROVIDER_VERSION }));
  return [
    {
      type: 'radio',
      id: 'provider',
      value: active.id,
      choices: shownProviders(options).map((provider) => ({ value: provider.id, label: box.t(`card.search.provider.${provider.id}`) })),
      onSelect: (value) => tools.store.write(PROVIDER_KEY, value, PROVIDER_VERSION),
    },
  ];
}
