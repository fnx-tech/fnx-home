import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { readOptions, type StoreWidgetOptions } from './options';

/** Reload, for a copy that runs a widget: the frame loads its page again. */
export function storeWidgetMenu(box: CardMenuBox<StoreWidgetOptions>, tools: CardMenuTools<StoreWidgetOptions>): CardMenuItem[] {
  if (!readOptions(box.options).id) return [];
  return [{ type: 'item', id: 'reload', label: box.t('card.store-widget.menu.reload'), onSelect: () => tools.send('reload') }];
}
