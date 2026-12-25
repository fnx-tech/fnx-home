import { Text } from '@fenix/ui';
import { Check } from 'lucide-react';
import type { AboutT, AboutWord } from './words';

/** Lines on the sky, one each, each after a check mark: the reason list of /extension and /make-home. */
export function CheckList({ items, t }: { items: readonly AboutWord[]; t: AboutT }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((key) => (
        <li key={key} className="flex items-start gap-3">
          <Check aria-hidden className="mt-1 size-5 shrink-0 text-status-success" />
          <Text size="lg" weight="medium">
            {t(key)}
          </Text>
        </li>
      ))}
    </ul>
  );
}
