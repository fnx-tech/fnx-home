import { defineCard } from '../../types';
import { SampleCard } from './SampleCard';

export const card = defineCard({
  id: 'sample',
  nameKey: 'card.sample.name',
  sizes: [
    { w: 1, h: 1 },
    { w: 2, h: 1 },
  ],
  startSize: { w: 1, h: 1 },
  outside: [],
  render: (box) => <SampleCard box={box} />,
});
