import { lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { internetMenu } from './menu';

export const card = defineCard({
  id: 'internet-view',
  nameKey: 'card.internet-view.name',
  sizes: [
    { w: 3, h: 2 },
    { w: 4, h: 2 },
    { w: 4, h: 6 },
  ],
  startSize: { w: 3, h: 2 },
  // The card draws its own tile, so Default is no frame; Solid puts the facts in a Fenix Card.
  face: 'none',
  defaultHidden: true,
  outside: [
    {
      address: 'https://fnx.tools/api/visitor',
      reason:
        'Our own server: it shows the visitor’s public address back with a rough country, city and provider (DB-IP Lite, credited) and a short list of the request headers it received. Nothing is stored on the server and no cookie is sent.',
      when: 'When the card opens, 30 minutes after the last try, and from the card’s Refresh.',
    },
  ],
  menu: internetMenu,
  render: lazyRender(async () => {
    const [{ InternetCard }, { serverClient }] = await Promise.all([import('./InternetCard'), import('../../platform/server/client')]);
    return ({ box }) => <InternetCard box={box} client={serverClient} />;
  }),
});
