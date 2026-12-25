import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';

/** The weather card has no options of its own (see card.tsx). */
type NoOptions = Record<string, never>;

/** The weather card's rows in its right-click menu: fetch now, and change the place (in the options sheet). */
export function weatherMenu(box: CardMenuBox<NoOptions>, tools: CardMenuTools<NoOptions>): CardMenuItem[] {
  const { openOptions } = tools;
  return [
    { type: 'item', id: 'refresh', label: box.t('card.weather.menu.refresh'), onSelect: () => tools.send('refresh') },
    ...(openOptions ? [{ type: 'item' as const, id: 'place', label: box.t('card.weather.menu.change-place'), onSelect: openOptions }] : []),
  ];
}
