import { cn, Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '@fenix/ui';
import { type FenixPartProps, NewBadge, NothingNew } from './FenixParts';

/** How many announcements the middle size lists. */
const COUNT = 3;

/** Row n is dropped when the box is shorter than n+1 rows need (a row of a two-line title is about 2.75rem). */
const ROW_FROM = ['', '[@container(max-height:5.5rem)]:hidden', '[@container(max-height:8.25rem)]:hidden'];

/**
 * 4×2: the latest three, a mark on the ones not yet seen. A title takes two lines before it gives way to
 * the mark with an ellipsis; on a box too short for three rows (measured in the box, not in cells) the lower rows drop first.
 */
export function FenixMiddle({ view }: FenixPartProps) {
  if (view.items.length === 0) return <NothingNew view={view} />;
  return (
    <ItemGroup className="h-full [container-type:size] justify-between">
      {view.items.slice(0, COUNT).map((item, index) => (
        <Item key={item.id} size="sm" className={cn('flex-nowrap gap-1 px-0 py-0.5', ROW_FROM[index])}>
          <ItemContent className="min-w-0 basis-0">
            <ItemTitle className="line-clamp-2 min-w-0 max-w-full" dir="auto">
              {item.title}
            </ItemTitle>
          </ItemContent>
          {item.isNew && (
            <ItemActions>
              <NewBadge view={view} />
            </ItemActions>
          )}
        </Item>
      ))}
    </ItemGroup>
  );
}
