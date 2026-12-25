import { ItemMedia, Text } from '@fenix/ui';
import type { PagesT, PagesWord } from './words';

/** Numbered steps: the number in a tile of the brand's colour, the step beside it. */
export function StepList({ steps, t }: { steps: readonly PagesWord[]; t: PagesT }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((key, index) => (
        <li key={key} className="flex items-start gap-3">
          <ItemMedia variant="icon" tone="primary">
            <Text as="span" size="xs" weight="bold" dir="ltr">
              {index + 1}
            </Text>
          </ItemMedia>
          <Text className="pt-1">{t(key)}</Text>
        </li>
      ))}
    </ol>
  );
}
