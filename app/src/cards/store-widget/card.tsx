import { lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { WIDGETS_BASE } from '../../platform/widgets/base';
import { storeWidgetMenu } from './menu';
import { boundsOf, DEFAULT_OPTIONS, nameOf, OPTIONS_VERSION, readOptions } from './options';

export const card = defineCard({
  id: 'store-widget',
  nameKey: 'card.store-widget.name',
  nameOf: (options, language) => nameOf(readOptions(options), language),
  sizes: [],
  freeResize: (options) => boundsOf(readOptions(options)),
  startSize: { w: 2, h: 2 },
  face: 'card',
  facePadding: 'none',
  defaultHidden: true,
  outside: [
    {
      address: WIDGETS_BASE,
      reason:
        'Reads the list of store widgets and downloads the files of the widgets the visitor added; the homepage runs each one in a sealed frame. The addresses a widget itself contacts are shown before it is added and enforced by its frame.',
      when: 'only once the visitor has added a widget: the list once a day, a widget file when it is added, updated, or missing from the device',
    },
  ],
  options: { version: OPTIONS_VERSION, defaults: DEFAULT_OPTIONS },
  copies: {},
  menu: storeWidgetMenu,
  render: lazyRender(() => import('./StoreWidgetCard').then((m) => m.StoreWidgetCard)),
});
