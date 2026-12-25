import type { CardMenuBox, CardMenuItem, CardMenuTools } from '../../platform/cards/types';
import { isAthanPlaying, stopAthan } from './athan';
import { type PrayerOptions, readOptions } from './options';

/** The prayer times card's rows in its right-click menu: a test reminder, Stop athan (only while it plays), and the calculation method (in the options sheet). */
export function prayerMenu(box: CardMenuBox<PrayerOptions>, tools: CardMenuTools<PrayerOptions>): CardMenuItem[] {
  const { reminders } = readOptions(box.options);
  const { openOptions } = tools;
  return [
    {
      type: 'item',
      id: 'test-reminder',
      label: box.t('card.prayer-times.menu.test-reminder'),
      disabled: !reminders.sound && !reminders.notify && reminders.atPrayer !== 'athan',
      onSelect: () => tools.send('test-reminder'),
    },
    ...(isAthanPlaying()
      ? [{ type: 'item' as const, id: 'stop-athan', label: box.t('card.prayer-times.menu.stop-athan'), onSelect: stopAthan }]
      : []),
    ...(openOptions ? [{ type: 'item' as const, id: 'method', label: box.t('card.prayer-times.menu.method'), onSelect: openOptions }] : []),
  ];
}
