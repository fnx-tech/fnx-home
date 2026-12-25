import { defineCard } from '../../types';
import { SampleCard } from '../sample/SampleCard';

export const card = defineCard({
  id: 'no-arabic',
  nameKey: 'card.no-arabic.name',
  sizes: [
    { w: 1, h: 1 },
    { w: 2, h: 1 },
  ],
  startSize: { w: 1, h: 1 },
  outside: [],
  render: (box) => <SampleCard box={box} />,
});
