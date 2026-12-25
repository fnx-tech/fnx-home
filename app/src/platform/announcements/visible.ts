import { inLanguage, type Language } from '../language/languages';
import type { Announcement } from '../server/types';

/** One announcement written in the page's language (English when it has no entry for it). */
export interface ShownAnnouncement {
  id: string;
  date: string;
  title: string;
  body: string;
  link: string | undefined;
  pinned: boolean;
}

/** "YYYY-MM-DD" of a moment, in the visitor's own day. */
export function dayOf(now: number): string {
  const date = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** An item is shown through its end date and hidden the day after. */
export function isCurrent(item: Announcement, today: string): boolean {
  return item.endDate === undefined || item.endDate >= today;
}

/** The current items for the page's language: pinned first, then the newest; ended items are left out. */
export function shownAnnouncements(items: readonly Announcement[], language: Language, today: string): ShownAnnouncement[] {
  return items
    .filter((item) => isCurrent(item, today))
    .map((item) => ({
      id: item.id,
      date: item.date,
      title: inLanguage(item.title, language),
      body: inLanguage(item.body, language),
      link: item.link,
      pinned: item.pinned === true,
    }))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The ids not yet seen. */
export function unseenIds(shown: readonly ShownAnnouncement[], seen: readonly string[]): string[] {
  return shown.filter((item) => !seen.includes(item.id)).map((item) => item.id);
}
