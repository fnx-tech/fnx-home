import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';

/** The card has no options of its own (see card.tsx). */
type NoOptions = Record<string, never>;

/** The card's rows in its right-click menu: ask the server again, and mark everything as read. */
export function fromFenixMenu(box: CardMenuBox<NoOptions>, tools: CardMenuTools<NoOptions>): CardMenuItem[] {
  return [
    { type: 'item', id: 'refresh', label: box.t('card.from-fenix.menu.refresh'), onSelect: () => tools.send('refresh') },
    { type: 'item', id: 'mark-read', label: box.t('card.from-fenix.menu.mark-read'), onSelect: () => tools.send('mark-read') },
  ];
}
