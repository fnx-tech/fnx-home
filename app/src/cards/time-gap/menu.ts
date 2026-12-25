import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import type { TimeGapOptions } from './options';

/** The time-gap card's row in its right-click menu: Add a city, which opens the options sheet where cities are searched. */
export function timeGapMenu(box: CardMenuBox<TimeGapOptions>, tools: CardMenuTools<TimeGapOptions>): CardMenuItem[] {
  const { openOptions } = tools;
  return openOptions ? [{ type: 'item', id: 'add-city', label: box.t('card.time-gap.menu.add-city'), onSelect: openOptions }] : [];
}
