import { lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { pricesMenu } from './menu';

export const card = defineCard({
  id: 'prices',
  nameKey: 'card.prices.name',
  sizes: [
    { w: 3, h: 2 },
    { w: 4, h: 2 },
    { w: 4, h: 4 },
    { w: 6, h: 4 },
    { w: 8, h: 6 },
  ],
  // The two large sizes add parts (coin changes and names, both graphs), so the platform's limit of three is raised.
  maxSizes: 5,
  startSize: { w: 3, h: 2 },
  // The card draws its own tile, so Default is no frame; Solid puts the prices in a Fenix Card.
  face: 'none',
  defaultHidden: true,
  outside: [
    {
      address: 'https://fnx.tools/api/prices',
      reason:
        'Our own server: the dollar per 100 USD in dinars, gold per mithqal (21 and 18 karat), the top three coins and 30 days of points for the graph, with the name and link of each source. Nothing about the visitor is sent.',
      when: 'When the card opens without a fresh saved answer, 15 minutes after the last try, and from the card’s Refresh.',
    },
  ],
  menu: pricesMenu,
  render: lazyRender(async () => {
    const [{ PricesCard }, { serverClient }] = await Promise.all([import('./PricesCard'), import('../../platform/server/client')]);
    return ({ box }) => <PricesCard box={box} client={serverClient} />;
  }),
});
