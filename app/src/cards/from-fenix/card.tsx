import { lazyRender } from '../../platform/cards/lazy';
import { defineCard } from '../../platform/cards/types';
import { fromFenixMenu } from './menu';

// No `copies`: one From Fenix card on the page at most (single instance, plan Task 9).
export const card = defineCard({
  id: 'from-fenix',
  nameKey: 'card.from-fenix.name',
  sizes: [
    { w: 3, h: 2 },
    { w: 4, h: 2 },
    { w: 4, h: 4 },
  ],
  startSize: { w: 3, h: 2 },
  // The card draws its own tile, so Default is no frame; Solid puts the announcements in a Fenix Card.
  face: 'none',
  defaultHidden: true,
  outside: [
    {
      address: 'https://fnx.tools/api/announcements',
      reason:
        'Our own server: the announcements file (id, date, title and text in each language, an optional link and end date). Nothing about the visitor is sent or kept.',
      when: 'When the card opens without a fresh saved answer, an hour after the last try, and from the card’s Refresh.',
    },
  ],
  menu: fromFenixMenu,
  render: lazyRender(async () => {
    const [{ FromFenixCard }, { serverClient }] = await Promise.all([import('./FromFenixCard'), import('../../platform/server/client')]);
    return ({ box }) => <FromFenixCard box={box} client={serverClient} />;
  }),
});
