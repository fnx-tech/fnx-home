import { Badge, Card, ItemActions, Text } from '@fenix/ui';
import type { ReactNode } from 'react';

export interface ChoiceTileProps {
  testId: string;
  name: string;
  selected: boolean;
  onSelect: () => void;
  /** A word shown as a Badge under the name (for example "In use"). */
  badge?: string;
  /** A tile of a selector strip: a sideways row on a phone, a list with the preview at the start from `sm` up. */
  strip?: boolean;
  /** The drawn preview, filling a 16:9 box. */
  children: ReactNode;
}

/** A clickable tile: a drawn preview and its name. */
export function ChoiceTile({ testId, name, selected, onSelect, badge, strip = false, children }: ChoiceTileProps) {
  return (
    // Fenix's clickable card (UI-X1): ItemActions gives the Card its tap, keys and pressed state; the Card draws the
    // look and its own `selected`. A Button would size the drawn preview as an icon.
    <ItemActions asChild role="button" tabIndex={0} selected={selected} onTap={onSelect} data-testid={testId}>
      <Card
        padding="none"
        interactive
        selected={selected}
        className={
          strip
            ? 'flex w-32 shrink-0 flex-col gap-2 p-1.5 sm:w-full sm:flex-row sm:items-center sm:gap-3'
            : 'flex min-w-0 flex-col gap-2 p-1.5'
        }
      >
        <div
          className={
            strip ? 'relative aspect-video w-full shrink-0 overflow-hidden sm:w-24' : 'relative aspect-video w-full overflow-hidden'
          }
        >
          {children}
        </div>
        <div className="flex min-w-0 flex-col items-start gap-1 px-1 pb-1 sm:p-0">
          <Text size="sm" weight="semibold" className="truncate">
            {name}
          </Text>
          {badge && <Badge size="sm">{badge}</Badge>}
        </div>
      </Card>
    </ItemActions>
  );
}
