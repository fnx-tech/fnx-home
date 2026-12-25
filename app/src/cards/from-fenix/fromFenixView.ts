import { formatTimeAgo } from '@fenix/ui';
import { dayOf, shownAnnouncements } from '../../platform/announcements/visible';
import type { Language } from '../../platform/language/languages';
import type { Announcements } from '../../platform/server/types';

const PREFIX = 'card.from-fenix.';

export interface FenixItemView {
  id: string;
  title: string;
  body: string;
  /** The date written for the page's language, digits Western. */
  dateLabel: string;
  link: string | undefined;
  pinned: boolean;
  isNew: boolean;
}

export interface FenixView {
  /** Current items only: pinned first, then the newest. */
  items: FenixItemView[];
  unseenCount: number;
  status: { updated: string | undefined; failed: string | undefined };
  words: Record<'new' | 'readMore' | 'markRead' | 'empty' | 'emptyHint' | 'pinned', string>;
}

interface FenixViewInput {
  announcements: Announcements | undefined;
  savedAt: number | undefined;
  seen: readonly string[];
  now: number;
  hasFailed: boolean;
  language: Language;
  t: (key: string) => string;
}

/** The words and values every size of the card shows (UI-K3c); a size picks the parts it needs. */
export function fromFenixView({ announcements, savedAt, seen, now, hasFailed, language, t }: FenixViewInput): FenixView {
  const word = (key: string) => t(`${PREFIX}${key}`);
  const dateFormat = new Intl.DateTimeFormat(`${language}-u-nu-latn`, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const items = shownAnnouncements(announcements?.items ?? [], language, dayOf(now)).map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    dateLabel: dateFormat.format(new Date(`${item.date}T00:00:00Z`)),
    link: item.link,
    pinned: item.pinned,
    isNew: !seen.includes(item.id),
  }));
  return {
    items,
    unseenCount: items.filter((item) => item.isNew).length,
    status: {
      updated: savedAt === undefined ? undefined : word('updated').replace('{when}', formatTimeAgo(savedAt, language, new Date(now))),
      failed: hasFailed ? word('failed') : undefined,
    },
    words: {
      new: word('new'),
      readMore: word('read-more'),
      markRead: word('mark-read'),
      empty: word('empty'),
      emptyHint: word('empty-hint'),
      pinned: word('pinned'),
    },
  };
}
