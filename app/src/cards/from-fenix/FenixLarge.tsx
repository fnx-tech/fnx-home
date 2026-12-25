import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@fenix/ui';
import { FenixFooter, type FenixPartProps, NewBadge, NothingNew, ReadMore } from './FenixParts';

/**
 * 4×4: the list of current announcements, each with its date and mark, title, text and link; the list scrolls when it is long.
 * The mark sits on the date line so the text has the full width. In a short box the text and link drop, then the status line.
 */
export function FenixLarge({ view, preview, onOpened, onMarkAllRead }: FenixPartProps) {
  if (view.items.length === 0) return <NothingNew view={view} />;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-1">
      <ItemGroup divided className="min-h-0 flex-1 overflow-y-auto">
        {view.items.map((item) => (
          <Item key={item.id} size="sm" className="flex-nowrap gap-1 px-0 py-1">
            <ItemContent className="min-w-0 basis-0 gap-0">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <ItemDescription className="line-clamp-1 [@container(max-width:9rem)]:hidden">{item.dateLabel}</ItemDescription>
                {item.isNew && <NewBadge view={view} />}
              </div>
              <ItemTitle className="block min-w-0 max-w-full [@container(max-height:10rem)]:truncate" dir="auto">
                {item.title}
              </ItemTitle>
              <ItemDescription className="line-clamp-3 [@container(max-height:10rem)]:hidden" dir="auto">
                {item.body}
              </ItemDescription>
              <div className="[@container(max-height:10rem)]:hidden">
                <ReadMore item={item} view={view} onOpened={onOpened} />
              </div>
            </ItemContent>
          </Item>
        ))}
      </ItemGroup>
      <div className="[@container(max-height:8rem)]:hidden">
        <FenixFooter view={view} preview={preview} onMarkAllRead={onMarkAllRead} />
      </div>
    </div>
  );
}
