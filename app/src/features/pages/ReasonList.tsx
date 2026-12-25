import { Text } from '@fenix/ui';
import { Check } from 'lucide-react';
import type { PagesT, PagesWord } from './words';

interface ReasonListProps {
  items: readonly PagesWord[];
  t: PagesT;
  /** Written as the page's main text, on the sky. */
  large?: boolean;
}

/** Reasons, one line each, each after a check mark. */
export function ReasonList({ items, t, large = false }: ReasonListProps) {
  return (
    <ul className={`flex flex-col ${large ? 'gap-4' : 'gap-2'}`}>
      {items.map((key) => (
        <li key={key} className="flex items-start gap-3">
          <Check aria-hidden className={`shrink-0 text-status-success ${large ? 'mt-1 size-5' : 'mt-0.5 size-4'}`} />
          <Text size={large ? 'lg' : undefined} weight={large ? 'medium' : undefined}>
            {t(key)}
          </Text>
        </li>
      ))}
    </ul>
  );
}
