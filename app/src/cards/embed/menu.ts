import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { type EmbedOptions, embedAddress, readOptions } from './options';

/** The embed card's rows in its right-click menu: Reload, and Open in new tab (a right click on the card's own button already has the link rows). */
export function embedMenu(box: CardMenuBox<EmbedOptions>, tools: CardMenuTools<EmbedOptions>): CardMenuItem[] {
  const address = embedAddress(readOptions(box.options));
  if (!address) return [];
  return [
    { type: 'item', id: 'reload', label: box.t('card.embed.menu.reload'), onSelect: () => tools.send('reload') },
    ...(tools.target.href
      ? []
      : [
          {
            type: 'item' as const,
            id: 'open',
            label: box.t('card.embed.open-new-tab'),
            onSelect: () => window.open(address, '_blank', 'noopener,noreferrer'),
          },
        ]),
  ];
}
