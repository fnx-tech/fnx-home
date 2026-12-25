import type { Announcements } from '../types';

export const announcementsFixture: Announcements = {
  version: 1,
  items: [
    {
      id: '2026-10-welcome',
      date: '2026-10-20',
      title: { en: 'Welcome to the new homepage', ar: 'أهلًا بك في الصفحة الرئيسية الجديدة' },
      body: { en: 'Pick your tools and arrange the page as you like.', ar: 'اختر أدواتك ورتّب الصفحة كما تحب.' },
      pinned: true,
    },
    {
      id: '2026-10-pdf',
      date: '2026-10-17',
      title: { en: 'A new PDF tool', ar: 'أداة جديدة لملفات PDF' },
      body: { en: 'Merge and split PDF files on your device.', ar: 'ادمج ملفات PDF وقسّمها على جهازك.' },
      link: 'https://fnx.tools/bentopdf/',
      endDate: '2026-12-31',
    },
  ],
};
