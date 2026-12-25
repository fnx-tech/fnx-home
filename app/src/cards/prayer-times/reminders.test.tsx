import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { prayerDay } from './compute';
import { PRAYER_OPTIONS_DEFAULTS, type PrayerOptions, readOptions, upgradeOptions } from './options';
import { PrayerOptionsPart } from './PrayerOptionsPart';
import { PrayerTimesCard } from './PrayerTimesCard';
import { forgetFiredReminders } from './usePrayerReminders';
import ar from './words/ar.json';
import en from './words/en.json';

const BAGHDAD = { latitude: 33.3152, longitude: 44.3661 };
// Wednesday 15 July 2026, 13:00 in Baghdad: Asr is next.
const NOON = '2026-07-15T10:00:00Z';
const MINUTE = 60_000;

const on = (change: Partial<PrayerOptions['reminders']> = {}): PrayerOptions => ({
  ...PRAYER_OPTIONS_DEFAULTS,
  reminders: { ...PRAYER_OPTIONS_DEFAULTS.reminders, on: true, ...change },
});

const asr = () => prayerDay(BAGHDAD, new Date(NOON), PRAYER_OPTIONS_DEFAULTS, 'Asia/Baghdad').list[3]?.time.getTime() as number;

const started = vi.fn();
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createOscillator() {
    return { type: '', frequency: { value: 0 }, connect: vi.fn(), start: started, stop: vi.fn() };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  }
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());
}

const notified = vi.fn();
class FakeNotification {
  static permission = 'granted';
  static requestPermission = vi.fn(() => Promise.resolve('granted'));
  constructor(title: string, init: unknown) {
    notified(title, init);
  }
}

function card(options: PrayerOptions, lang: 'en' | 'ar' = 'en', extra: Partial<CardBox> = {}) {
  const words = (lang === 'en' ? en : ar) as Record<string, string>;
  const box = { w: 6, h: 1, size: '6x1', t: (key: string) => words[key] ?? key, language: lang, options, id: 'prayer-times', ...extra };
  return <PrayerTimesCard box={box as CardBox} />;
}

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOON));
  started.mockClear();
  notified.mockClear();
  FakeNotification.permission = 'granted';
  FakeNotification.requestPermission.mockClear();
  forgetFiredReminders();
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('Notification', FakeNotification);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('prayer reminders: the options', () => {
  it('start off, ten minutes, all prayers but Sunrise, sound on, notification off', () => {
    expect(PRAYER_OPTIONS_DEFAULTS.reminders).toEqual({
      on: false,
      minutesBefore: 10,
      prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
      sound: true,
      notify: false,
      atPrayer: 'nothing',
      muezzin: 'standard-1',
      volume: 70,
    });
  });

  it('upgrading version 1 keeps the saved method and school and adds the reminders', () => {
    expect(upgradeOptions({ method: 'karachi', school: 'hanafi' }, 1)).toEqual({
      method: 'karachi',
      school: 'hanafi',
      reminders: PRAYER_OPTIONS_DEFAULTS.reminders,
    });
  });

  it('reading drops unknown reminder values', () => {
    const read = readOptions({ reminders: { on: true, minutesBefore: 7, prayers: ['asr', 'nope'], sound: 'x' } });
    expect(read.reminders).toEqual({
      on: true,
      minutesBefore: 10,
      prayers: ['asr'],
      sound: true,
      notify: false,
      atPrayer: 'nothing',
      muezzin: 'standard-1',
      volume: 70,
    });
  });
});

describe('prayer reminders: firing', () => {
  it('stays quiet when off', () => {
    render(card(PRAYER_OPTIONS_DEFAULTS));
    act(() => vi.advanceTimersByTime(4 * 60 * MINUTE));
    expect(started).not.toHaveBeenCalled();
    expect(notified).not.toHaveBeenCalled();
  });

  it('chimes and notifies ten minutes before Asr, not earlier', () => {
    render(card(on({ notify: true })));
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE - 1000 - Date.now()));
    expect(started).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1500));
    expect(started).toHaveBeenCalledTimes(3);
    expect(notified).toHaveBeenCalledTimes(1);
    expect(notified).toHaveBeenCalledWith('Asr in 10 minutes', { icon: '/icon-192.png' });
  });

  it('words the notification in Arabic with the right plural', () => {
    render(card(on({ notify: true, minutesBefore: 5 }), 'ar'));
    act(() => vi.advanceTimersByTime(asr() - 5 * MINUTE + 500 - Date.now()));
    expect(notified).toHaveBeenCalledWith('العصر بعد 5 دقائق', { icon: '/icon-192.png' });
  });

  it('reschedules after each one and skips a prayer that is not ticked', () => {
    render(card(on({ prayers: ['asr', 'isha'] })));
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE + 500 - Date.now()));
    expect(started).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(5 * 60 * MINUTE)); // Maghrib passes (not ticked), then Isha's reminder
    expect(started).toHaveBeenCalledTimes(6);
  });

  it('plays no sound when sound is off, and no notification without permission', () => {
    FakeNotification.permission = 'default';
    render(card(on({ sound: false, notify: true })));
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE + 500 - Date.now()));
    expect(started).not.toHaveBeenCalled();
    expect(notified).not.toHaveBeenCalled();
  });

  it('does nothing when the browser blocks audio', () => {
    vi.stubGlobal(
      'AudioContext',
      class extends FakeAudioContext {
        state = 'suspended';
        resume = vi.fn(() => Promise.reject(new Error('blocked')));
      },
    );
    render(card(on()));
    expect(() => act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE + 500 - Date.now()))).not.toThrow();
    expect(started).not.toHaveBeenCalled();
  });

  it('never fires in a preview', () => {
    render(card(on({ notify: true }), 'en', { preview: true }));
    act(() => vi.advanceTimersByTime(4 * 60 * MINUTE));
    expect(started).not.toHaveBeenCalled();
    expect(notified).not.toHaveBeenCalled();
  });

  it('fires once even with two prayer cards', () => {
    render(
      <>
        {card(on({ notify: true }))}
        {card(on({ notify: true }))}
      </>,
    );
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE + 500 - Date.now()));
    expect(notified).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledTimes(3);
  });

  it('hands scheduling to the other card when the one that scheduled unmounts', () => {
    const view = render(
      <>
        <div key="a">{card(on({ notify: true }))}</div>
        <div key="b">{card(on({ notify: true }))}</div>
      </>,
    );
    view.rerender(<div key="b">{card(on({ notify: true }))}</div>);
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE + 500 - Date.now()));
    expect(notified).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledTimes(3);
  });

  it('renews after an options change', () => {
    const view = render(card(on({ minutesBefore: 30 })));
    view.rerender(card(on({ minutesBefore: 5 })));
    act(() => vi.advanceTimersByTime(asr() - 30 * MINUTE + 500 - Date.now()));
    expect(started).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(25 * MINUTE));
    expect(started).toHaveBeenCalledTimes(3);
  });
});

describe('prayer reminders: a hidden tab', () => {
  it('fires a reminder under two minutes late when the tab shows again', () => {
    render(card(on()));
    setVisibility('hidden');
    // The timers were throttled: the clock moves, the timeout does not run.
    vi.setSystemTime(new Date(asr() - 10 * MINUTE + 90_000));
    setVisibility('visible');
    expect(started).toHaveBeenCalledTimes(3);
  });

  it('skips a reminder two minutes late or more', () => {
    render(card(on()));
    setVisibility('hidden');
    vi.setSystemTime(new Date(asr() - 10 * MINUTE + 5 * MINUTE));
    setVisibility('visible');
    expect(started).not.toHaveBeenCalled();
  });
});

describe('prayer reminders: the options part', () => {
  const t = (key: string) => (en as Record<string, string>)[key] ?? key;

  it('shows the details only when on, with the open-tab note', () => {
    const view = render(<PrayerOptionsPart value={PRAYER_OPTIONS_DEFAULTS} onChange={vi.fn()} t={t} language="en" />);
    expect(screen.getByText('Reminders work while the homepage is open in a tab.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    view.rerender(<PrayerOptionsPart value={on()} onChange={vi.fn()} t={t} language="en" />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(6);
    expect(screen.getByRole('checkbox', { name: 'Sunrise' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Asr' })).toBeChecked();
  });

  it('turns reminders on and unticks a prayer', () => {
    const onChange = vi.fn();
    const view = render(<PrayerOptionsPart value={PRAYER_OPTIONS_DEFAULTS} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Prayer reminders' }));
    expect(onChange).toHaveBeenLastCalledWith(on());
    view.rerender(<PrayerOptionsPart value={on()} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Asr' }));
    expect(onChange).toHaveBeenLastCalledWith(on({ prayers: ['fajr', 'dhuhr', 'maghrib', 'isha'] }));
  });

  it('asks for notification permission once and turns the switch on when granted', async () => {
    vi.useRealTimers();
    FakeNotification.permission = 'default';
    const onChange = vi.fn();
    render(<PrayerOptionsPart value={on()} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Show a notification' }));
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(on({ notify: true })));
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);
  });

  it('adds notify to the newest options when the permission answer comes after another change', async () => {
    vi.useRealTimers();
    FakeNotification.permission = 'default';
    let answer: (value: string) => void = () => undefined;
    FakeNotification.requestPermission.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          answer = resolve;
        }),
    );
    const onChange = vi.fn();
    const view = render(<PrayerOptionsPart value={on()} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Show a notification' }));
    view.rerender(<PrayerOptionsPart value={on({ sound: false })} onChange={onChange} t={t} language="en" />);
    answer('granted');
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith(on({ sound: false, notify: true })));
  });

  it('keeps the switch off and says why when permission is denied', async () => {
    vi.useRealTimers();
    FakeNotification.permission = 'default';
    FakeNotification.requestPermission.mockResolvedValueOnce('denied');
    const onChange = vi.fn();
    render(<PrayerOptionsPart value={on()} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Show a notification' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Notifications are not allowed');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: 'Show a notification' })).not.toBeChecked();
  });

  describe('the test reminder button', () => {
    const press = () => fireEvent.click(screen.getByRole('button', { name: 'Test reminder' }));
    const part = (change: Partial<PrayerOptions['reminders']>) => (
      <PrayerOptionsPart value={on(change)} onChange={vi.fn()} t={t} language="en" />
    );

    it('plays the chime and shows the notification for the next prayer', () => {
      render(part({ sound: true, notify: true }));
      press();
      expect(started).toHaveBeenCalledTimes(3);
      expect(notified).toHaveBeenCalledTimes(1);
      expect(notified.mock.calls[0]?.[0]).toMatch(/^\w+ in 10 minutes$/);
    });

    it('only plays the chime when notify is off', () => {
      render(part({ sound: true, notify: false }));
      press();
      expect(started).toHaveBeenCalledTimes(3);
      expect(notified).not.toHaveBeenCalled();
    });

    it('only notifies when sound is off', () => {
      render(part({ sound: false, notify: true }));
      press();
      expect(started).not.toHaveBeenCalled();
      expect(notified).toHaveBeenCalledTimes(1);
    });

    it('is disabled with a hint when both are off', () => {
      render(part({ sound: false, notify: false }));
      expect(screen.getByRole('button', { name: 'Test reminder' })).toBeDisabled();
      expect(screen.getByText('Turn on sound or notification to test')).toBeInTheDocument();
    });

    it('asks permission when undecided, then notifies; shows the note when denied', async () => {
      vi.useRealTimers();
      FakeNotification.permission = 'default';
      FakeNotification.requestPermission.mockImplementationOnce(() => {
        FakeNotification.permission = 'granted';
        return Promise.resolve('granted');
      });
      const view = render(part({ sound: true, notify: true }));
      press();
      await vi.waitFor(() => expect(notified).toHaveBeenCalledTimes(1));
      expect(started).toHaveBeenCalledTimes(3);
      view.unmount();
      FakeNotification.permission = 'default';
      FakeNotification.requestPermission.mockResolvedValueOnce('denied');
      render(part({ sound: false, notify: true }));
      press();
      expect(await screen.findByRole('alert')).toHaveTextContent('Notifications are not allowed');
      expect(notified).toHaveBeenCalledTimes(1);
    });
  });
});
