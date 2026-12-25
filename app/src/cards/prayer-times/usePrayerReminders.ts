import { useEffect, useId, useState } from 'react';
import { playAthan, soundAtPrayer } from './athan';
import { playChime } from './chime';
import { type PrayerId, prayerDay } from './compute';
import type { PrayerOptions } from './options';
import { counted } from './prayerView';

/** A reminder this much late or less still sounds; later than that it is skipped (a hidden tab may wake long after). */
export const LATE_LIMIT_MS = 2 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
/** The app icon in public/. */
export const REMINDER_ICON = '/icon-192.png';

/** Only one prayer card may schedule, even when there are two on the page. */
let owner: string | null = null;
/** Active cards waiting for the owner to leave; each one retries when it does. */
const waiting = new Set<() => void>();
/** Reminders already fired, kept outside the effect so an options change cannot fire one again. */
const fired = new Map<string, number>();

/** For tests: forgets which reminders have fired. */
export function forgetFiredReminders() {
  fired.clear();
}

interface Reminder {
  id: PrayerId;
  at: number;
  /** 'before' is the chime-and-notification reminder; 'at' is the one at the prayer time itself. */
  when: 'before' | 'at';
}

interface UsePrayerRemindersInput {
  place: { latitude: number; longitude: number };
  options: PrayerOptions;
  timeZone: string | undefined;
  preview?: boolean;
  t: (key: string) => string;
  language?: string;
}

function remindersAround(now: number, input: UsePrayerRemindersInput): Reminder[] {
  const { reminders } = input.options;
  const offset = reminders.minutesBefore * 60_000;
  // With 0 minutes the one reminder is the prayer-time one; otherwise the prayer time gets a second one only when something is chosen for it.
  const hasAt = offset === 0 || reminders.atPrayer !== 'nothing';
  return [-DAY_MS, 0, DAY_MS].flatMap((shift) =>
    prayerDay(input.place, new Date(now + shift), input.options, input.timeZone)
      .list.filter((moment) => reminders.prayers.includes(moment.id))
      .flatMap((moment): Reminder[] => {
        const time = moment.time.getTime();
        return [
          ...(offset > 0 ? [{ id: moment.id, at: time - offset, when: 'before' as const }] : []),
          ...(hasAt ? [{ id: moment.id, at: time, when: 'at' as const }] : []),
        ];
      }),
  );
}

/** Sounds and shows one reminder for a prayer, as the scheduler does and as the options' test button does. 'before' is the minutes-before reminder: the chime (when sound is on) and the notification. 'at' is the prayer time: the choice "At prayer time" (chime, athan or nothing); with 0 minutes it is also the only reminder, so it keeps the sound switch and the notification, and the athan replaces the chime. */
export function announce(
  id: PrayerId,
  input: Pick<UsePrayerRemindersInput, 'options' | 'language' | 't'>,
  when: 'before' | 'at' = 'before',
) {
  const { reminders } = input.options;
  const text =
    reminders.minutesBefore === 0
      ? input.t('card.prayer-times.reminder.now')
      : input
          .t('card.prayer-times.reminder.in')
          .replace('{minutes}', counted('minutes', reminders.minutesBefore, input.language ?? 'en', input.t));
  const title = text.replace('{prayer}', input.t(`card.prayer-times.${id}`));
  const isOnlyOne = reminders.minutesBefore === 0;
  const chosen = soundAtPrayer(reminders.atPrayer, reminders.muezzin);
  if (when === 'before') {
    if (reminders.sound) playChime();
  } else if (chosen === 'athan') playAthan(reminders.muezzin, reminders.volume);
  else if (chosen === 'chime' || (isOnlyOne && reminders.sound)) playChime();
  if (
    reminders.notify &&
    (when === 'before' || isOnlyOne) &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  ) {
    try {
      new Notification(title, { icon: REMINDER_ICON });
    } catch {
      // Some browsers only allow notifications from a service worker: nothing to do.
    }
  }
}

/** The options' Test reminder and the menu's: the athan when it is what is chosen for the prayer time, else the minutes-before reminder. */
export function announceTest(id: PrayerId, input: Pick<UsePrayerRemindersInput, 'options' | 'language' | 't'>) {
  announce(id, input, input.options.reminders.atPrayer === 'athan' ? 'at' : 'before');
}

/** Schedules the next prayer reminder with one timeout and renews it after each one, on any change of the options or the place, and when the tab becomes visible again. Does nothing in a preview. */
export function usePrayerReminders(input: UsePrayerRemindersInput) {
  const me = useId();
  const [turn, setTurn] = useState(0);
  const { options, place, timeZone, preview, language } = input;
  const { reminders } = options;
  const active = Boolean(reminders.on) && !preview;
  const key = JSON.stringify([options, place.latitude, place.longitude, timeZone, language]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for every input the run reads.
  useEffect(() => {
    if (!active) return;
    if (owner !== null) {
      const retry = () => setTurn((n) => n + 1);
      waiting.add(retry);
      return () => {
        waiting.delete(retry);
      };
    }
    owner = me;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      clearTimeout(timer);
      const now = Date.now();
      for (const [name, at] of fired) if (now - at > 2 * DAY_MS) fired.delete(name);
      const all = remindersAround(now, input).sort((a, b) => a.at - b.at);
      for (const reminder of all) {
        const name = `${reminder.id}@${reminder.at}`;
        if (reminder.at <= now && now - reminder.at < LATE_LIMIT_MS && !fired.has(name)) {
          fired.set(name, now);
          announce(reminder.id, input, reminder.when);
        }
      }
      const next = all.find((reminder) => reminder.at > now);
      if (next) timer = setTimeout(run, next.at - now);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisible);
    run();
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      if (owner === me) {
        owner = null;
        for (const retry of [...waiting]) retry();
      }
    };
  }, [active, key, me, turn]);
}
