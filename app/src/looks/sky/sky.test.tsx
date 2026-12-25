import { MotionProvider } from '@fenix/ui';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { SkyBackground } from './SkyBackground';
import { SkyPreview } from './SkyPreview';
import { HOUR_MARKS } from './scenes/AstrolabeScene';
import { SKY_IDS, SKY_STORE_KEY, SKY_STORE_VERSION, type SkyId } from './skyIds';
import { skyStateAt } from './skyState';
import { sunTimes } from './solar';
import { useSkyChoice } from './useSkyChoice';
import { useSkyTheme } from './useSkyTheme';

const BAGHDAD = 'Asia/Baghdad';
/** Baghdad has kept UTC+3 all year since 2008. */
const baghdad = (day: string, hours: number) => new Date(Date.parse(`${day}T00:00:00+03:00`) + hours * 3_600_000);
const SUMMER = '2026-06-21';
const WINTER = '2026-12-21';

const part = (container: HTMLElement, name: string) => container.querySelectorAll(`[data-sky-part="${name}"]`).length;
const animations = (container: HTMLElement) => container.querySelectorAll('animate, animateTransform').length;

/** Waits for the chosen scene's lazy chunk (FT-N2): the svg holds more than its gradient and backdrop. */
const drawn = (container: HTMLElement) => waitFor(() => expect(container.querySelector('svg > :not(defs):not(rect)')).not.toBeNull());

afterEach(cleanup);

describe('sunrise and sunset from the time zone', () => {
  it.each([
    [SUMMER, 4.6, 5.2, 19, 19.5],
    [WINTER, 6.8, 7.3, 16.8, 17.3],
  ])('in Baghdad on %s the sun rises before it sets, at the hours of the season', (day, riseFrom, riseTo, setFrom, setTo) => {
    const { sunrise, sunset } = sunTimes(baghdad(day, 12), BAGHDAD);
    expect(sunrise).toBeLessThan(sunset);
    expect(sunrise).toBeGreaterThan(riseFrom);
    expect(sunrise).toBeLessThan(riseTo);
    expect(sunset).toBeGreaterThan(setFrom);
    expect(sunset).toBeLessThan(setTo);
  });

  it('falls back to the UTC offset for a zone not in the table', () => {
    const { sunrise, sunset } = sunTimes(new Date('2026-03-20T12:00:00Z'), 'Etc/GMT-3');
    // At the equinox, on the zone's own meridian, the sun rises near six and sets near eighteen.
    expect(sunrise).toBeGreaterThan(5.5);
    expect(sunset).toBeLessThan(18.5);
  });
});

describe('the sun and moon on their arc', () => {
  it.each(SKY_IDS)('%s: at local noon the sun is at the top of its arc', async (sky) => {
    for (const day of [SUMMER, WINTER]) {
      const { sunrise, sunset } = sunTimes(baghdad(day, 12), BAGHDAD);
      const solarNoon = skyStateAt(baghdad(day, (sunrise + sunset) / 2), BAGHDAD, sky);
      expect(solarNoon.isDay).toBe(true);
      expect(solarNoon.progress).toBeCloseTo(0.5, 2);
      // The clock's noon is within minutes of the sun's, so the sun is at the top to the eye.
      expect(skyStateAt(baghdad(day, 12), BAGHDAD, sky).height).toBeGreaterThan(0.98);
    }
    const { container } = render(<SkyPreview sky={sky} date={baghdad(SUMMER, 12)} timeZone={BAGHDAD} />);
    await drawn(container);
    expect(part(container, 'sun')).toBe(1);
    expect(part(container, 'moon')).toBe(0);
  });

  it.each(SKY_IDS)('%s: at midnight the moon is at the top of its arc', async (sky) => {
    for (const day of [SUMMER, WINTER]) {
      const midnight = skyStateAt(baghdad(day, 0), BAGHDAD, sky);
      expect(midnight.isDay).toBe(false);
      expect(midnight.height).toBeGreaterThan(0.98);
    }
    const { container } = render(<SkyPreview sky={sky} date={baghdad(SUMMER, 0)} timeZone={BAGHDAD} />);
    await drawn(container);
    expect(part(container, 'moon')).toBe(1);
    expect(part(container, 'sun')).toBe(0);
  });
});

describe('birds and owls', () => {
  // The first three skies keep their creatures; the later ones have their own life (lamps, windows, a caravan).
  it.each(['garden', 'astrolabe', 'tigris'] as const)('%s: owls at night, birds by day', async (sky) => {
    const night = render(<SkyPreview sky={sky} date={baghdad(WINTER, 2)} timeZone={BAGHDAD} />);
    await drawn(night.container);
    expect(part(night.container, 'owl')).toBe(1);
    expect(part(night.container, 'birds')).toBe(0);
    night.unmount();
    const day = render(<SkyPreview sky={sky} date={baghdad(WINTER, 10)} timeZone={BAGHDAD} />);
    await drawn(day.container);
    expect(part(day.container, 'birds')).toBeGreaterThan(0);
    expect(part(day.container, 'owl')).toBe(0);
  });
});

describe('the astrolabe hour marks', () => {
  it('draws all five marks, the 12 included', () => {
    expect(HOUR_MARKS.map(([, label]) => label)).toEqual(['6', '9', '12', '15', '18']);
  });
});

describe('motion', () => {
  it.each(SKY_IDS)('%s: nothing animates when Fenix asks for still motion', async (sky) => {
    const { container } = render(
      <MotionProvider motion="off">
        <SkyBackground sky={sky} timeZone={BAGHDAD} />
      </MotionProvider>,
    );
    await drawn(container);
    expect(container.querySelector('svg')).toHaveAttribute('data-sky-motion', 'still');
    expect(animations(container)).toBe(0);
  });

  it('moves when motion is on', async () => {
    const { container } = render(
      <MotionProvider motion="on">
        <SkyBackground sky="garden" timeZone={BAGHDAD} />
      </MotionProvider>,
    );
    await drawn(container);
    expect(container.querySelector('svg')).toHaveAttribute('data-sky-motion', 'moving');
    // The garden's clouds drift at every hour.
    expect(animations(container)).toBeGreaterThan(0);
  });

  it('the small sky for a card never animates', () => {
    const { container } = render(
      <MotionProvider motion="on">
        <SkyPreview sky="garden" date={baghdad(SUMMER, 9)} timeZone={BAGHDAD} />
      </MotionProvider>,
    );
    expect(animations(container)).toBe(0);
  });
});

function ChoiceProbe({ store, onChoice }: { store: DeviceStore; onChoice: (choice: ReturnType<typeof useSkyChoice>) => void }) {
  onChoice(useSkyChoice({ store }));
  return null;
}

describe('the visitor’s choice', () => {
  const readChoice = (store: DeviceStore) => {
    let latest: ReturnType<typeof useSkyChoice> | undefined;
    const view = render(<ChoiceProbe store={store} onChoice={(choice) => (latest = choice)} />);
    if (!latest) throw new Error('The probe did not render.');
    return { choice: latest, unmount: view.unmount };
  };

  it('starts on the astrolabe', () => {
    expect(readChoice(createDeviceStore(createMemoryBackend())).choice.sky).toBe('astrolabe');
  });

  it('is saved and read back on the next start', () => {
    const backend = createMemoryBackend();
    const first = readChoice(createDeviceStore(backend));
    act(() => first.choice.setSky('tigris'));
    first.unmount();
    expect(readChoice(createDeviceStore(backend)).choice.sky).toBe('tigris');
  });

  it('falls back to the astrolabe when the saved value is not a sky', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write<string>(SKY_STORE_KEY, 'volcano', SKY_STORE_VERSION);
    expect(readChoice(store).choice.sky satisfies SkyId).toBe('astrolabe');
  });
});

describe('the theme follows the sky', () => {
  it('is dark at night and light at midday in Baghdad', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-15T21:00:00Z')); // midnight in Baghdad
    const night = renderHook(() => useSkyTheme('astrolabe', 'Asia/Baghdad'));
    expect(night.result.current.isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    night.unmount();
    vi.setSystemTime(new Date('2026-07-15T09:00:00Z')); // noon in Baghdad
    const day = renderHook(() => useSkyTheme('astrolabe', 'Asia/Baghdad'));
    expect(day.result.current.isDark).toBe(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    day.unmount();
    vi.useRealTimers();
  });
});
