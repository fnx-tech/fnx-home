import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';

/** The prices card has no options of its own (see card.tsx). */
type NoOptions = Record<string, never>;

/** The card's row in its right-click menu: ask the server now. */
export function pricesMenu(box: CardMenuBox<NoOptions>, tools: CardMenuTools<NoOptions>): CardMenuItem[] {
  return [{ type: 'item', id: 'refresh', label: box.t('card.prices.menu.refresh'), onSelect: () => tools.send('refresh') }];
}
