import { Button, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle, Skeleton } from '@fenix/ui';
import type { BookmarkStatus } from '../../platform/extension/readiness';
import { availableStoreLinks, STORE_LINKS } from '../../platform/extension/storeLinks';

export interface BookmarkNoticeProps {
  state: BookmarkStatus;
  t: (key: string) => string;
  /** Opens the extension's "Allow bookmarks" window. */
  onAllow: () => void;
}

/** What a bookmark strip shows in place of its sites: loading, no extension (with the store link once set), no permission, a missing folder, a failed read, or an empty folder. */
export function BookmarkNotice({ state, t, onAllow }: BookmarkNoticeProps) {
  if (state === 'loading') return <Skeleton className="h-8 w-full" aria-label={t('card.favorites.bookmarks.loading')} />;
  const key = { 'no-extension': 'none', 'permission-needed': 'permission', 'not-found': 'missing', failed: 'failed', ready: 'empty' }[
    state
  ];
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{t(`card.favorites.bookmarks.${key}.title`)}</EmptyTitle>
        <EmptyDescription>{t(`card.favorites.bookmarks.${key}.description`)}</EmptyDescription>
      </EmptyHeader>
      {state === 'permission-needed' && (
        <EmptyContent>
          <Button size="sm" onClick={onAllow}>
            {t('card.favorites.bookmarks.permission.allow')}
          </Button>
        </EmptyContent>
      )}
      {state === 'no-extension' && availableStoreLinks(STORE_LINKS).length > 0 && (
        <EmptyContent>
          {availableStoreLinks(STORE_LINKS).map(({ kind, href }) => (
            <Button key={kind} asChild variant="outline" size="sm">
              <a href={href} target="_blank" rel="noreferrer">
                {t('card.favorites.bookmarks.none.install')}
              </a>
            </Button>
          ))}
        </EmptyContent>
      )}
    </Empty>
  );
}
