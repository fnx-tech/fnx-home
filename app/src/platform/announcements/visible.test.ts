import { describe, expect, it } from 'vitest';
import type { Announcement } from '../server/types';
import { dayOf, isCurrent, shownAnnouncements, unseenIds } from './visible';

const item = (id: string, date: string, extra: Partial<Announcement> = {}): Announcement => ({
  id,
  date,
  title: { en: `Title ${id}`, ar: `عنوان ${id}` },
  body: { en: `Body ${id}`, ar: `نص ${id}` },
  ...extra,
});

describe('the announcements shown', () => {
  it('writes each item in the page’s language and falls back to English', () => {
    const items = [item('a', '2026-10-01'), item('b', '2026-10-02', { title: { en: 'Only English' }, body: { en: 'Only English body' } })];
    expect(shownAnnouncements(items, 'ar', '2026-10-22').map((shown) => shown.title)).toEqual(['Only English', 'عنوان a']);
    expect(shownAnnouncements(items, 'fr', '2026-10-22').map((shown) => shown.title)).toEqual(['Only English', 'Title a']);
  });

  it('shows an item through its end date and hides it the day after', () => {
    const ending = item('a', '2026-10-01', { endDate: '2026-10-22' });
    expect(isCurrent(ending, '2026-10-22')).toBe(true);
    expect(isCurrent(ending, '2026-10-23')).toBe(false);
    expect(isCurrent(item('b', '2026-10-01'), '2030-01-01')).toBe(true);
    expect(shownAnnouncements([ending], 'en', '2026-10-23')).toEqual([]);
  });

  it('puts pinned items first, then the newest', () => {
    const items = [item('old', '2026-09-01'), item('new', '2026-10-20'), item('pinned', '2026-08-01', { pinned: true })];
    expect(shownAnnouncements(items, 'en', '2026-10-22').map((shown) => shown.id)).toEqual(['pinned', 'new', 'old']);
  });

  it('lists the ids not yet seen', () => {
    const shown = shownAnnouncements([item('a', '2026-10-01'), item('b', '2026-10-02')], 'en', '2026-10-22');
    expect(unseenIds(shown, ['a'])).toEqual(['b']);
    expect(unseenIds(shown, ['a', 'b', 'gone'])).toEqual([]);
  });

  it('writes a day as YYYY-MM-DD in the visitor’s own day', () => {
    expect(dayOf(new Date(2026, 9, 5, 23, 30).getTime())).toBe('2026-10-05');
  });
});
