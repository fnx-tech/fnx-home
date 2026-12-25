import { Text } from '@fenix/ui';
import type { CardBox } from '../../types';

export function SampleCard({ box }: { box: CardBox }) {
  return (
    <div>
      <Text>{box.t('card.sample.name')}</Text>
      {box.size === '2x1' && <Text>{box.t('card.sample.wide')}</Text>}
    </div>
  );
}
