import { lazyPart, lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { embedMenu } from './menu';
import { DEFAULT_OPTIONS, OPTIONS_VERSION } from './options';

export const card = defineCard({
  id: 'embed',
  nameKey: 'card.embed.name',
  sizes: [],
  freeResize: { minW: 4, maxW: 20, minH: 3, maxH: 12 },
  startSize: { w: 6, h: 4 },
  // The look's one Card frame holds the page edge to edge under every surface.
  face: 'card',
  defaultHidden: true,
  facePadding: 'none',
  outside: [
    {
      address: 'The page address the visitor sets (any https address); a Google Calendar or OneDrive embed link is only a suggestion',
      reason:
        'Shows that page inside the card in a sandboxed frame, and opens it in a new tab on request; the browser loads it straight from that page.',
      when: "only when the visitor has set an address in the card's options, each time the card is shown or its Open in new tab button is used",
    },
  ],
  options: {
    version: OPTIONS_VERSION,
    defaults: DEFAULT_OPTIONS,
    Part: lazyPart(() => import('./EmbedOptionsPart').then((m) => m.EmbedOptionsPart)),
  },
  copies: {},
  menu: embedMenu,
  render: lazyRender(() => import('./EmbedCard').then((m) => m.EmbedCard)),
});
