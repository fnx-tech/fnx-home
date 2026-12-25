import type { CardBox } from '../../platform/cards/types';
import { Notice } from './Notice';
import type { StoreWidgetOptions } from './options';

interface MissingFileProps {
  box: CardBox & { options?: StoreWidgetOptions };
  options: StoreWidgetOptions;
}

/** The widget's file is gone from this device: says so, and the button asks the page to open Add from file for this widget only. */
export function MissingFile({ box, options }: MissingFileProps) {
  const addFromFile = box.addFromFile;
  return (
    <Notice
      box={box}
      kind="missing"
      title={box.t('card.store-widget.missing')}
      shortTitle={box.t('card.store-widget.missing-short')}
      hint={box.t('card.store-widget.missing-hint')}
      action={addFromFile && { label: box.t('card.store-widget.add-again'), run: () => addFromFile(options.id) }}
    />
  );
}
