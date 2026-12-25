import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox, CardMenuBox } from '../../platform/cards/types';
import { forgetAthan, isAthanPlaying, MUEZZIN_IDS, playAthan, recordingOf, soundAtPrayer } from './athan';
import { prayerDay } from './compute';
import { prayerMenu } from './menu';
import { PRAYER_OPTIONS_DEFAULTS, PRAYER_OPTIONS_VERSION, type PrayerOptions, readOptions, upgradeOptions } from './options';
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
const t = (key: string) => (en as Record<string, string>)[key] ?? key;

const made: string[] = [];
const instances: FakeAudio[] = [];
const played = vi.fn();
const paused = vi.fn();
class FakeAudio {
  volume = 1;
  currentTime = 0;
  preload = '';
  private ended: (() => void) | undefined;
  constructor(public src: string) {
    made.push(src);
    instances.push(this);
  }
  addEventListener(name: string, handler: () => void) {
    if (name === 'ended') this.ended = handler;
  }
  load = vi.fn();
  play = vi.fn(() => {
    played(this.src, this.volume);
    return Promise.resolve();
  });
  pause = vi.fn(() => paused(this.src));
  finish() {
    this.ended?.();
  }
}

const chimed = vi.fn();
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createOscillator() {
    return { type: '', frequency: { value: 0 }, connect: vi.fn(), start: chimed, stop: vi.fn() };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  }
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());
}

function card(options: PrayerOptions, lang: 'en' | 'ar' = 'en') {
  const words = (lang === 'en' ? en : ar) as Record<string, string>;
  const box = { w: 6, h: 1, size: '6x1', t: (key: string) => words[key] ?? key, language: lang, options, id: 'prayer-times' };
  return <PrayerTimesCard box={box as CardBox} />;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOON));
  made.length = 0;
  instances.length = 0;
  played.mockClear();
  paused.mockClear();
  chimed.mockClear();
  forgetFiredReminders();
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => {
  cleanup();
  forgetAthan();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the athan: the choice', () => {
  it('plays the athan only when it is chosen and the muezzin has a recording', () => {
    expect(soundAtPrayer('athan', 'standard-1')).toBe('athan');
    expect(soundAtPrayer('athan', 'standard-2')).toBe('athan');
    expect(soundAtPrayer('chime', 'standard-1')).toBe('chime');
    expect(soundAtPrayer('nothing', 'standard-1')).toBe('nothing');
  });

  it('falls back to the chime for Fajr and Shia, which have no recording yet', () => {
    expect(MUEZZIN_IDS).toEqual(['standard-1', 'standard-2', 'fajr', 'shia']);
    expect(recordingOf('fajr')).toBeUndefined();
    expect(recordingOf('shia')).toBeUndefined();
    expect(soundAtPrayer('athan', 'fajr')).toBe('chime');
    expect(soundAtPrayer('athan', 'shia')).toBe('chime');
    playAthan('shia', 50);
    expect(made).toEqual([]);
    expect(chimed).toHaveBeenCalledTimes(3);
  });

  it('starts with nothing at the prayer time, upgrades version 2 and drops bad values', () => {
    expect(PRAYER_OPTIONS_VERSION).toBe(3);
    expect(PRAYER_OPTIONS_DEFAULTS.reminders).toMatchObject({ atPrayer: 'nothing', muezzin: 'standard-1', volume: 70 });
    const old = {
      method: 'karachi',
      school: 'hanafi',
      reminders: { on: true, minutesBefore: 5, prayers: ['asr'], sound: false, notify: false },
    };
    expect(upgradeOptions(old, 2).reminders).toEqual({
      on: true,
      minutesBefore: 5,
      prayers: ['asr'],
      sound: false,
      notify: false,
      atPrayer: 'nothing',
      muezzin: 'standard-1',
      volume: 70,
    });
    expect(readOptions({ reminders: { atPrayer: 'loud', muezzin: 'nope', volume: 400 } }).reminders).toMatchObject({
      atPrayer: 'nothing',
      muezzin: 'standard-1',
      volume: 70,
    });
  });
});

describe('the athan: loading', () => {
  it('loads nothing when the card or the options open, even with the athan chosen', () => {
    render(card(on({ atPrayer: 'athan' })));
    render(<PrayerOptionsPart value={on({ atPrayer: 'athan' })} onChange={vi.fn()} t={t} language="en" />);
    expect(made).toEqual([]);
    expect(played).not.toHaveBeenCalled();
  });

  it('loads a recording when it is picked, and not before', () => {
    const onChange = vi.fn();
    const view = render(<PrayerOptionsPart value={on()} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('radio', { name: 'Athan' }));
    expect(made).toEqual(['/athan/standard-1.mp3']);
    expect(onChange.mock.calls[0]?.[0].reminders.atPrayer).toBe('athan');
    view.unmount();
    expect(played).not.toHaveBeenCalled();
  });
});

describe('the athan: the reminder', () => {
  it('plays at the prayer time at the saved volume, while the minutes-before reminder stays the chime', () => {
    render(card(on({ atPrayer: 'athan', volume: 40 })));
    act(() => vi.advanceTimersByTime(asr() - 10 * MINUTE - Date.now() + 1000));
    expect(chimed).toHaveBeenCalledTimes(3);
    expect(played).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(10 * MINUTE));
    expect(played).toHaveBeenCalledTimes(1);
    expect(played).toHaveBeenCalledWith('/athan/standard-1.mp3', 0.4);
    expect(chimed).toHaveBeenCalledTimes(3);
  });

  it('sounds the chime at the prayer time for a muezzin with no recording', () => {
    render(card(on({ atPrayer: 'athan', muezzin: 'fajr', sound: false })));
    act(() => vi.advanceTimersByTime(asr() - Date.now() + 1000));
    expect(played).not.toHaveBeenCalled();
    expect(made).toEqual([]);
    expect(chimed).toHaveBeenCalledTimes(3);
  });

  it('adds nothing at the prayer time when it is set to Nothing', () => {
    render(card(on({ atPrayer: 'nothing' })));
    act(() => vi.advanceTimersByTime(asr() - Date.now() + 1000));
    expect(chimed).toHaveBeenCalledTimes(3);
    expect(played).not.toHaveBeenCalled();
  });

  it('at 0 minutes the one reminder plays the athan instead of the chime', () => {
    render(card(on({ atPrayer: 'athan', minutesBefore: 0 })));
    act(() => vi.advanceTimersByTime(asr() - Date.now() + 1000));
    expect(played).toHaveBeenCalledTimes(1);
    expect(chimed).not.toHaveBeenCalled();
  });
});

describe('the athan: the test and Stop', () => {
  it('Test plays the athan, a Stop button shows while it plays, and Stop pauses it', () => {
    render(<PrayerOptionsPart value={on({ atPrayer: 'athan', volume: 100 })} onChange={vi.fn()} t={t} language="en" />);
    expect(screen.queryByRole('button', { name: 'Stop athan' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Test reminder' }));
    expect(played).toHaveBeenCalledWith('/athan/standard-1.mp3', 1);
    expect(isAthanPlaying()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Stop athan' }));
    expect(paused).toHaveBeenCalledTimes(1);
    expect(isAthanPlaying()).toBe(false);
    expect(screen.queryByRole('button', { name: 'Stop athan' })).toBeNull();
  });

  it('the Stop button goes away when the recording ends', () => {
    render(<PrayerOptionsPart value={on({ atPrayer: 'athan' })} onChange={vi.fn()} t={t} language="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Test reminder' }));
    expect(screen.getByRole('button', { name: 'Stop athan' })).toBeInTheDocument();
    act(() => instances[0]?.finish());
    expect(screen.queryByRole('button', { name: 'Stop athan' })).toBeNull();
  });

  it('the right-click menu shows Stop athan only while it plays', () => {
    const box = { options: on({ atPrayer: 'athan' }), t } as unknown as CardMenuBox<PrayerOptions>;
    const tools = { send: vi.fn(), openOptions: vi.fn() };
    const ids = () => prayerMenu(box, tools as never).map((item) => (item.type === 'item' ? item.id : item.type));
    expect(ids()).not.toContain('stop-athan');
    playAthan('standard-1', 70);
    expect(ids()).toContain('stop-athan');
    const stop = prayerMenu(box, tools as never).find((item) => item.type === 'item' && item.id === 'stop-athan');
    if (stop?.type === 'item') stop.onSelect();
    expect(isAthanPlaying()).toBe(false);
  });

  it('shows Fajr and Shia as coming soon and the credit for the picked recording', () => {
    render(<PrayerOptionsPart value={on({ atPrayer: 'athan' })} onChange={vi.fn()} t={t} language="en" />);
    expect(screen.getByText('Fajr and Shia athan recordings coming soon. Until then they sound the chime.')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'The Adhan - Muslim Call to Prayer' });
    expect(link).toHaveAttribute('href', expect.stringContaining('commons.wikimedia.org'));
    expect(link.parentElement).toHaveTextContent('Atcovi, CC BY-SA 4.0, via Wikimedia Commons');
  });
});

describe('the athan: words', () => {
  it('has every athan key in both languages', () => {
    const keys = Object.keys(en).filter((key) => key.includes('.athan.') || key.endsWith('stop-athan'));
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) expect((ar as Record<string, string>)[key], key).toBeTruthy();
  });
});
