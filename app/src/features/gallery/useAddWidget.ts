import type { StoreWidgetOptions } from '../../cards/store-widget/options';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { STORE_WIDGET_CARD } from './storeTab';

/** Puts a new copy of the host card on the page with `options` already stored, so the card never draws without its widget. */
export function useAddWidget(
  settings: Pick<CardSettings, 'addCopy'>,
  onAdded?: (id: string) => void,
): (options: StoreWidgetOptions) => boolean {
  return (options) => {
    const id = settings.addCopy(STORE_WIDGET_CARD, { ...options });
    if (!id) return false;
    onAdded?.(id);
    return true;
  };
}
