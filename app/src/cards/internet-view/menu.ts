import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';

/** The card has no options of its own (see card.tsx). */
type NoOptions = Record<string, never>;

/** The card's row in its right-click menu: ask the server again now. */
export function internetMenu(box: CardMenuBox<NoOptions>, tools: CardMenuTools<NoOptions>): CardMenuItem[] {
  return [{ type: 'item', id: 'refresh', label: box.t('card.internet-view.menu.refresh'), onSelect: () => tools.send('refresh') }];
}
