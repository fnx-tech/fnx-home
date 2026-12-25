import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { ModeSettings } from './ModeSettings';
import {
  DEFAULT_MODE_SETTINGS,
  isDarkAt,
  MODE_STORE_KEY,
  MODE_STORE_VERSION,
  type ModeSettings as Settings,
  upgradeMode,
} from './modePreferences';
import { applyStoredMode } from './storedMode';
import { useColourMode } from './useColourMode';

const at = (hours: number, minutes = 0, seconds = 0) => new Date(2026, 5, 21, hours, minutes, seconds);
const schedule = (darkAt: string, lightAt: string): Settings => ({ mode: 'schedule', manual: 'light', darkAt, lightAt });
const newStore = () => createDeviceStore(createMemoryBackend());
const words: Record<string, string> = {
  'mode.title': 'Dark and light',
  'mode.manual': 'Manual',
  'mode.schedule': 'Follow a schedule',
  'mode.dark-at': 'Turns dark at',
  'mode.light-at': 'Turns light at',
};
const t = (key: string) => words[key] ?? key;

/** A computer that asks for dark or light, and can switch while the page is open. */
function fakeComputer(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  window.matchMedia = vi.fn(() => query) as unknown as typeof window.matchMedia; // jsdom has no matchMedia; this one has only what the hook reads
  return {
    switchTo(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'matchMedia');
  vi.useRealTimers();
  document.documentElement.classList.remove('dark');
});

describe('whether it is dark at a time', () => {
  it('follows the manual choice at any hour', () => {
    expect(isDarkAt({ ...DEFAULT_MODE_SETTINGS, mode: 'manual', manual: 'dark' }, at(12))).toBe(true);
    expect(isDarkAt({ ...DEFAULT_MODE_SETTINGS, mode: 'manual', manual: 'light' }, at(23))).toBe(false);
  });

  it.each([
    [5, 59, true],
    [6, 0, false],
    [12, 0, false],
    [17, 59, false],
    [18, 0, true],
    [23, 59, true],
    [0, 0, true],
  ])('dark 18:00 to light 06:00, at %i:%i dark is %s', (h, m, dark) => {
    expect(isDarkAt(schedule('18:00', '06:00'), at(h, m))).toBe(dark);
  });

  it.each([
    [5, 59, false],
    [6, 0, true],
    [12, 0, true],
    [17, 59, true],
    [18, 0, false],
    [23, 0, false],
  ])('dark 06:00 to light 18:00 (same day), at %i:%i dark is %s', (h, m, dark) => {
    expect(isDarkAt(schedule('06:00', '18:00'), at(h, m))).toBe(dark);
  });

  it('never turns dark when both times are equal', () => {
    expect(isDarkAt(schedule('08:00', '08:00'), at(8))).toBe(false);
  });

  it('follows the computer for system, at any hour', () => {
    expect(isDarkAt(DEFAULT_MODE_SETTINGS, at(12), true)).toBe(true);
    expect(isDarkAt(DEFAULT_MODE_SETTINGS, at(23), false)).toBe(false);
  });
});

describe('the stored mode', () => {
  it('follows the computer for a new visitor', () => {
    expect(DEFAULT_MODE_SETTINGS.mode).toBe('system');
    expect(MODE_STORE_VERSION).toBe(2);
  });

  it('keeps a version 1 choice through the upgrade', () => {
    const store = newStore();
    store.write(MODE_STORE_KEY, schedule('20:00', '07:00'), 1);
    expect(store.read(MODE_STORE_KEY, { version: MODE_STORE_VERSION, upgrade: upgradeMode })).toEqual(schedule('20:00', '07:00'));
    expect(upgradeMode({ mode: 'nope' })).toEqual(DEFAULT_MODE_SETTINGS);
  });
});

describe('useColourMode', () => {
  it('follows the computer with nothing stored, and switches live when the computer does', () => {
    const computer = fakeComputer(true);
    const { result } = renderHook(() => useColourMode({ store: newStore() }));
    expect(result.current.isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    act(() => computer.switchTo(false));
    expect(result.current.isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('reads a version 1 schedule saved before system existed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(21));
    fakeComputer(false);
    const store = newStore();
    store.write(MODE_STORE_KEY, schedule('18:00', '06:00'), 1);
    expect(renderHook(() => useColourMode({ store })).result.current.isDark).toBe(true);
  });

  it('starts light with nothing stored where the browser cannot say, and keeps the class off <html>', () => {
    const { result } = renderHook(() => useColourMode({ store: newStore() }));
    expect(result.current.isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('puts the class on <html> for a stored manual dark', () => {
    const store = newStore();
    store.write(MODE_STORE_KEY, { ...DEFAULT_MODE_SETTINGS, mode: 'manual', manual: 'dark' }, MODE_STORE_VERSION);
    const { result } = renderHook(() => useColourMode({ store }));
    expect(result.current.isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('follows a schedule across midnight and changes on the minute', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(17, 59, 30));
    const store = newStore();
    store.write(MODE_STORE_KEY, schedule('18:00', '06:00'), MODE_STORE_VERSION);
    const { result } = renderHook(() => useColourMode({ store }));
    expect(result.current.isDark).toBe(false);
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('turns light at the morning time of a schedule across midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(5, 59, 30));
    const store = newStore();
    store.write(MODE_STORE_KEY, schedule('18:00', '06:00'), MODE_STORE_VERSION);
    const { result } = renderHook(() => useColourMode({ store }));
    expect(result.current.isDark).toBe(true);
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(result.current.isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('ignores a stored value of the wrong shape', () => {
    const store = newStore();
    store.write(MODE_STORE_KEY, { mode: 'nope' }, MODE_STORE_VERSION);
    const { result } = renderHook(() => useColourMode({ store }));
    expect(result.current.isDark).toBe(false);
  });
});

describe('ModeSettings', () => {
  beforeEach(() => document.documentElement.classList.remove('dark'));

  it('switches to dark by hand and stores it as look.mode version 2', () => {
    const store = newStore();
    render(<ModeSettings t={t} store={store} />);
    // following the computer is the default, so pick Manual first
    fireEvent.click(screen.getByRole('radio', { name: 'Manual' }));
    fireEvent.click(screen.getByRole('button', { name: /dark/i }));
    expect(store.read(MODE_STORE_KEY, { version: MODE_STORE_VERSION })).toEqual({
      ...DEFAULT_MODE_SETTINGS,
      mode: 'manual',
      manual: 'dark',
    });
  });

  it('offers Follow system first, picked by default, with no times or switch under it', () => {
    render(<ModeSettings t={t} store={newStore()} />);
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Follow system', 'Manual', 'Follow a schedule']);
    expect(screen.getByRole('radio', { name: 'Follow system' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('Turns dark at')).toBeNull();
  });

  it('says Follow system in Arabic', () => {
    render(<ModeSettings t={t} locale="ar" store={newStore()} />);
    expect(screen.getByRole('radio', { name: 'حسب النظام' })).toBeInTheDocument();
  });

  it('shows the two times for a schedule, and stores a choice made back to it', () => {
    const store = newStore();
    render(<ModeSettings t={t} store={store} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Follow a schedule' }));
    expect(screen.getByText('Turns dark at')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Manual' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Follow a schedule' }));
    expect(store.read(MODE_STORE_KEY, { version: MODE_STORE_VERSION })).toMatchObject({
      mode: 'schedule',
      darkAt: '18:00',
      lightAt: '06:00',
    });
    expect(screen.getByText('Turns dark at')).toBeInTheDocument();
    expect(screen.getByText('Turns light at')).toBeInTheDocument();
  });
});

describe('applyStoredMode', () => {
  it('puts the class on <html> before any render when the stored mode is dark', () => {
    const store = newStore();
    store.write(MODE_STORE_KEY, { ...DEFAULT_MODE_SETTINGS, mode: 'manual', manual: 'dark' }, MODE_STORE_VERSION);
    applyStoredMode(store, at(12));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('follows the computer when nothing is stored, whatever the hour', () => {
    fakeComputer(true);
    applyStoredMode(newStore(), at(9));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fakeComputer(false);
    applyStoredMode(newStore(), at(21));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
