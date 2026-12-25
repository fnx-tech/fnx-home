import { Text } from '@fenix/ui';
import { type FenixPartProps, NewBadge, NothingNew, ReadMore } from './FenixParts';

/**
 * 3×2: the latest announcement: its date and mark, its title, and its link when it has one. In a short or narrow box the
 * link drops first, then the title keeps one line; in a narrow box the date steps aside for the mark.
 */
export function FenixSmall({ view, onOpened }: FenixPartProps) {
  const latest = view.items[0];
  if (!latest) return <NothingNew view={view} />;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <Text size="xs" weight="normal" className="truncate [@container(max-width:7rem)]:hidden">
          {latest.dateLabel}
        </Text>
        {latest.isNew && <NewBadge view={view} />}
      </div>
      <Text size="sm" weight="semibold" className="line-clamp-2 [@container(max-height:3rem)]:line-clamp-1">
        {latest.title}
      </Text>
      <div className="flex min-h-4 [@container(max-height:4.5rem)]:hidden">
        <ReadMore item={latest} view={view} onOpened={onOpened} />
      </div>
    </div>
  );
}
