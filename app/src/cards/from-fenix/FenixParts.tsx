import { Badge, Button, Empty, EmptyDescription, EmptyHeader, EmptyTitle, Text } from '@fenix/ui';
import type { FenixItemView, FenixView } from './fromFenixView';

export interface FenixPartProps {
  view: FenixView;
  /** True in the gallery: the buttons stay out (a still picture does nothing). */
  preview: boolean;
  /** The visitor opened an item's link. */
  onOpened: (id: string) => void;
  onMarkAllRead: () => void;
}

/** The mark on an item the visitor has not seen. */
export function NewBadge({ view }: { view: FenixView }) {
  return (
    <Badge tone="info" size="xs" className="shrink-0">
      {view.words.new}
    </Badge>
  );
}

/** What the card says when no announcement is current. */
export function NothingNew({ view }: { view: FenixView }) {
  return (
    <Empty className="size-full">
      <EmptyHeader>
        <EmptyTitle>{view.words.empty}</EmptyTitle>
        <EmptyDescription>{view.words.emptyHint}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The link of an item, when it has one; opening it counts as seeing it. */
export function ReadMore({ item, view, onOpened }: { item: FenixItemView; view: FenixView; onOpened: (id: string) => void }) {
  if (!item.link) return null;
  return (
    <Button asChild variant="link" size="xs" className="p-0">
      <a href={item.link} target="_blank" rel="noopener noreferrer" onClick={() => onOpened(item.id)}>
        {view.words.readMore}
        <span className="sr-only">: {item.title}</span>
      </a>
    </Button>
  );
}

/** The line under the list: the status, and the button that marks everything as read while something is unread. */
export function FenixFooter({ view, preview, onMarkAllRead }: Pick<FenixPartProps, 'view' | 'preview' | 'onMarkAllRead'>) {
  const warning = view.status.failed;
  const text = warning ?? view.status.updated;
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      {text && (
        <Text size="xs" weight="normal" tone={warning ? 'warning' : undefined} role="status" className="truncate">
          {text}
        </Text>
      )}
      {!preview && view.unseenCount > 0 && (
        <Button variant="link" size="xs" className="shrink-0 p-0" onClick={onMarkAllRead}>
          {view.words.markRead}
        </Button>
      )}
    </div>
  );
}
