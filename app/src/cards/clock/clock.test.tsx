import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { secondHandTransition } from './AnalogFace';
import { card } from './card';
import { DigitalFace } from './DigitalFace';
import { clockMenu } from './menu';
import { ClockOptionsPart } from './OptionsPart';
import { type ClockOptions, DEFAULT_OPTIONS, OPTIONS_VERSION, readOptions, upgradeOptions, zoneOf } from './options';
import { isTall, isWide, liveShowKeys } from './shape';
import ar from './words/ar.json';
import en from './words/en.json';

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('@fenix/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@fenix/ui')>()),
  useReducedMotion: () => motion.reduced,
}));

const words = { en, ar } as const;
type Lang = keyof typeof words;

function show(size: string, lang: Lang, options: Partial<ClockOptions> = {}, surface?: Pick<CardBox, 'surface' | 'surfaceColor'>) {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const t = (key: string) => (words[lang] as Record<string, string>)[key] ?? key;
  return render(card.render({ w, h, size, t, language: lang, options: { ...DEFAULT_OPTIONS, ...options }, id: 'clock', ...surface }));
}

const svgTexts = (container: HTMLElement) => Array.from(container.querySelectorAll('svg text')).map((n) => n.textContent);

/** A lazy card face is fetched on its first draw and is ready at once after that: draw it once so the tests below read it straight away. */
beforeAll(async () => {
  show('2x2', 'en');
  await waitFor(() => expect(document.body.querySelector('[class*="skeletons-bg"]')).toBeNull());
  cleanup();
});

// Wednesday 15 July 2026, 14:05 local; Hijri: 1 Safar 1448.
beforeEach(() => {
  motion.reduced = false;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 6, 15, 14, 5, 20));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('clock card: digital face', () => {
  it('the square shows the time and the short weekday and date only', () => {
    show('2x2', 'en');
    expect(screen.getByText('14:05')).toBeInTheDocument();
    expect(screen.getByText('Wed, Jul 15, 2026')).toBeInTheDocument();
    expect(screen.queryByText(/1448/)).toBeNull();
    expect(screen.queryByText('Wednesday')).toBeNull();
  });

  it('the rectangle adds the weekday, the date with its month and the Hijri date with its month, and no month row', () => {
    for (const size of ['2x4', '3x6', '6x12']) {
      const { container } = show(size, 'en');
      expect(screen.getByText('14:05')).toBeInTheDocument();
      expect(screen.getByText('Wednesday')).toBeInTheDocument();
      expect(screen.getByText('July 15, 2026')).toBeInTheDocument();
      expect(screen.getByText(/Safar 1, 1448/)).toBeInTheDocument();
      expect(screen.queryByText('Safar')).toBeNull();
      expect(container.textContent).not.toMatch(/Tammuz|Gregorian month|Hijri month/);
      cleanup();
    }
  });

  it('decides the shape from the box: two squares tall or more is the rectangle', () => {
    expect(isTall(2, 4)).toBe(true);
    expect(isTall(3, 6)).toBe(true);
    expect(isTall(2, 3)).toBe(false);
    expect(isTall(4, 4)).toBe(false);
    show('4x4', 'en');
    expect(screen.queryByText(/1448/)).toBeNull();
    expect(screen.queryByText('Wednesday')).toBeNull();
  });

  it('the rectangle names the place only when it is not the device', () => {
    show('2x4', 'en', { place: 'tokyo' });
    expect(screen.getByText('Tokyo')).toBeInTheDocument();
    cleanup();
    const { container } = show('2x4', 'en');
    expect(container.textContent).not.toContain('This device');
  });

  it('Arabic shows Western digits and Iraqi names', () => {
    const { container } = show('3x6', 'ar');
    const text = container.textContent ?? '';
    expect(text).toContain('14:05');
    expect(text).toContain('15 تموز 2026');
    expect(text).toContain('1 صفر 1448');
    expect(text).not.toMatch(/[٠-٩۰-۹]/);
  });

  it('shows 24-hour time and moves on at the whole minute', () => {
    vi.setSystemTime(new Date(2026, 6, 15, 0, 7, 59, 500));
    const { container } = show('2x2', 'en');
    expect(container.textContent).toContain('00:07');
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(container.textContent).toContain('00:08');
  });

  it('does not tick each second', () => {
    const { container } = show('2x2', 'en');
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(container.textContent).toContain('14:05');
  });
});

describe('clock card: digital tile size', () => {
  it('widens the tile for a long Arabic date so it is not clipped', () => {
    const date = 'الخميس 22 تشرين الأول';
    const { container } = render(<DigitalFace time="14:05" marker="" date={date} />);
    const box = container.querySelector('svg')?.getAttribute('viewBox')?.split(' ');
    expect(Number(box?.[2])).toBeGreaterThanOrEqual(date.length * 10 + 24);
    cleanup();
    const short = render(<DigitalFace time="14:05" marker="" date="" />);
    expect(short.container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 170 170');
  });
});

describe('clock card: options', () => {
  it('hour12 shows AM/PM, in Arabic with the Arabic markers', () => {
    const en12 = show('2x2', 'en', { hour12: true });
    expect(screen.getByText('2:05')).toBeInTheDocument();
    expect(en12.container.textContent).toMatch(/2:05\s?PM/);
    cleanup();
    const { container } = show('2x2', 'ar', { hour12: true });
    expect(container.textContent).toMatch(/2:05\s?م/);
  });

  it('a zone other than the device: Tokyo, and the date moves with it', () => {
    vi.setSystemTime(new Date(Date.UTC(2026, 6, 15, 22, 30, 0)));
    show('3x6', 'en', { place: 'tokyo' });
    expect(screen.getByText('07:30')).toBeInTheDocument();
    expect(screen.getByText('Thursday')).toBeInTheDocument();
    expect(screen.getByText('July 16, 2026')).toBeInTheDocument();
  });

  it('New York is behind UTC', () => {
    vi.setSystemTime(new Date(Date.UTC(2026, 6, 15, 11, 5, 0)));
    show('2x2', 'en', { place: 'new-york' });
    expect(screen.getByText('07:05')).toBeInTheDocument();
  });

  it('turning the weekday, month and year off leaves them out', () => {
    show('3x6', 'en', { showWeekday: false, showMonth: false, showYear: false });
    expect(screen.queryByText('Wednesday')).toBeNull();
    expect(screen.queryByText(/July/)).toBeNull();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.queryByText(/2026/)).toBeNull();
  });

  it('turning day, month and year off removes the date and the Hijri line', () => {
    const { container } = show('3x6', 'en', { showWeekday: false, showDay: false, showMonth: false, showYear: false });
    expect(container.textContent).toBe('14:05');
  });

  it('fills missing or wrong stored options from the defaults', () => {
    expect(readOptions(undefined)).toEqual(DEFAULT_OPTIONS);
    expect(readOptions({ face: 'nope', hour12: 'yes', showDay: false })).toEqual({ ...DEFAULT_OPTIONS, showDay: false });
  });
});

describe('clock card: analog faces', () => {
  it('classic has the numbers 1 to 12, 60 ticks and three hands', () => {
    const { container } = show('2x2', 'en', { face: 'classic', showWeekday: false, showDay: false, showMonth: false, showYear: false });
    expect(svgTexts(container)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(container.querySelectorAll('svg line').length).toBe(60 + 3);
    expect(container.querySelector('[data-hand="hour"]')).not.toBeNull();
    expect(container.querySelector('[data-hand="minute"]')).not.toBeNull();
    expect(container.querySelector('[data-hand="second"]')).not.toBeNull();
  });

  it('modern has no numbers', () => {
    const { container } = show('2x2', 'en', { face: 'modern', showWeekday: false, showDay: false, showMonth: false, showYear: false });
    expect(container.querySelectorAll('svg text').length).toBe(0);
    expect(container.querySelectorAll('svg line').length).toBe(60 + 3);
  });

  it('puts the hands at the zone time (14:05:20 is 62.5 deg for the hour, 32 for the minute)', () => {
    const { container } = show('2x2', 'en', { face: 'modern' });
    const angle = (hand: string) =>
      Number(/rotate\(([\d.]+)/.exec(container.querySelector(`[data-hand="${hand}"]`)?.getAttribute('transform') ?? '')?.[1]);
    expect(angle('hour')).toBeCloseTo(62.5, 1);
    expect(angle('minute')).toBeCloseTo(32, 1);
  });

  it('uses only brand colour classes, no hex or rgb', () => {
    const { container } = show('3x6', 'en', { face: 'classic' });
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
  });

  it('ticks every second; the second hand sweeps, or jumps with reduced motion', () => {
    const { container } = show('2x2', 'en', { face: 'classic' });
    const hand = () => container.querySelector<HTMLElement>('[data-hand="second"]');
    const before = hand()?.style.transform;
    expect(hand()?.style.transition).toContain('1s');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(hand()?.style.transform).not.toBe(before);
    cleanup();
    motion.reduced = true;
    const again = show('2x2', 'en', { face: 'classic' });
    expect(again.container.querySelector<HTMLElement>('[data-hand="second"]')?.style.transition).toBe('none');
  });

  it('the square draws no date on the dial; the rectangle puts the dates under it', () => {
    const { container } = show('3x3', 'en', { face: 'modern' });
    expect(container.querySelector('[data-part="date"]')).toBeNull();
    expect(container.querySelector('svg text')).toBeNull();
    expect(container.textContent).not.toMatch(/Wednesday|1448|2026/);
    cleanup();
    show('2x4', 'en', { face: 'modern' });
    expect(screen.getByText('July 15, 2026')).toBeInTheDocument();
    cleanup();
    show('3x6', 'en', { face: 'classic' });
    expect(screen.getByText('Wednesday')).toBeInTheDocument();
    expect(screen.getByText(/Safar 1, 1448/)).toBeInTheDocument();
  });
});

/** Makes the next rendered card measure `side` px square: jsdom has no layout. */
function measured(side: number) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: side, height: side } as DOMRect);
}

describe('clock card: the date on a square', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('digital: weekday, day, month and year each show and hide', () => {
    const face = 'digital';
    const all = show('2x2', 'en', { face });
    expect(all.container.textContent).toContain('Wed, Jul 15, 2026');
    cleanup();
    expect(show('2x2', 'en', { face, showWeekday: false }).container.textContent).toContain('Jul 15, 2026');
    expect(screen.queryByText(/Wed/)).toBeNull();
    cleanup();
    expect(show('2x2', 'en', { face, showDay: false }).container.textContent).toContain('Wed, Jul, 2026');
    cleanup();
    expect(show('2x2', 'en', { face, showMonth: false }).container.textContent).toContain('Wed, 15, 2026');
    cleanup();
    expect(show('2x2', 'en', { face, showYear: false }).container.textContent).toContain('Wed, Jul 15');
    expect(screen.queryByText(/2026/)).toBeNull();
  });

  it('digital: the date stays where it is set at 9 px or more and goes whole under that', () => {
    // the English date lays the face out in 204 units, so 9 px needs a 102 px box
    measured(102);
    show('2x2', 'en');
    expect(screen.getByText('Wed, Jul 15, 2026')).toBeInTheDocument();
    cleanup();
    vi.restoreAllMocks();
    measured(101);
    show('2x2', 'en');
    expect(screen.getByText('14:05')).toBeInTheDocument();
    expect(screen.queryByText(/2026/)).toBeNull();
  });

  it('Arabic digital square: the weekday on one line and the date under it', () => {
    show('2x2', 'ar');
    expect(screen.getByText('الأربعاء')).toBeInTheDocument();
    expect(screen.getByText('15 تموز 2026')).toBeInTheDocument();
    expect(screen.queryByText(/الأربعاء 15/)).toBeNull();
  });

  it('Arabic digital square: whole date from 112 px, day and month from 87 px, none under that', () => {
    measured(112);
    show('2x2', 'ar');
    expect(screen.getByText('15 تموز 2026')).toBeInTheDocument();
    cleanup();
    vi.restoreAllMocks();
    measured(111);
    show('2x2', 'ar');
    expect(screen.getByText('15 تموز')).toBeInTheDocument();
    expect(screen.getByText('الأربعاء')).toBeInTheDocument();
    expect(screen.queryByText(/2026/)).toBeNull();
    cleanup();
    vi.restoreAllMocks();
    measured(87);
    show('2x2', 'ar');
    expect(screen.getByText('15 تموز')).toBeInTheDocument();
    cleanup();
    vi.restoreAllMocks();
    measured(86);
    show('2x2', 'ar');
    expect(screen.queryByText(/تموز/)).toBeNull();
    expect(screen.queryByText('الأربعاء')).toBeNull();
    expect(screen.getByText('14:05')).toBeInTheDocument();
  });

  it('Arabic digital square: the longest month and weekday names are not clipped', () => {
    // "كانون الثاني" is the longest month; "الأربعاء" the longest weekday.
    vi.setSystemTime(new Date(2026, 0, 29, 14, 5, 20));
    const { container } = show('2x2', 'ar');
    expect(screen.getByText('29 كانون الثاني 2026')).toBeInTheDocument();
    const box = container.querySelector('svg')?.getAttribute('viewBox')?.split(' ');
    expect(Number(box?.[2])).toBeGreaterThanOrEqual('29 كانون الثاني 2026'.length * 10 + 24);
    cleanup();
    vi.setSystemTime(new Date(2026, 11, 23, 14, 5, 20));
    show('2x2', 'ar');
    expect(screen.getByText('الأربعاء')).toBeInTheDocument();
    expect(screen.getByText('23 كانون الأول 2026')).toBeInTheDocument();
  });

  it('Arabic digital square: every switch off writes no date, each one alone writes only its part', () => {
    const off = { showWeekday: false, showDay: false, showMonth: false, showYear: false };
    expect(show('2x2', 'ar', off).container.textContent).toBe('14:05');
    cleanup();
    show('2x2', 'ar', { ...off, showWeekday: true });
    expect(screen.getByText('الأربعاء')).toBeInTheDocument();
    expect(screen.queryByText(/تموز|15/)).toBeNull();
    cleanup();
    show('2x2', 'ar', { ...off, showMonth: true });
    expect(screen.getByText('تموز')).toBeInTheDocument();
    expect(screen.queryByText('الأربعاء')).toBeNull();
    cleanup();
    show('2x2', 'ar', { ...off, showYear: true });
    expect(screen.getByText('2026')).toBeInTheDocument();
    cleanup();
    show('2x2', 'ar', { showWeekday: false });
    expect(screen.getByText('15 تموز 2026')).toBeInTheDocument();
    expect(screen.queryByText('الأربعاء')).toBeNull();
  });

  it('English digital square stays one line: weekday, month, day, year, from 102 px', () => {
    measured(102);
    show('2x2', 'en');
    expect(screen.getByText('Wed, Jul 15, 2026')).toBeInTheDocument();
    expect(screen.queryByText('Wednesday')).toBeNull();
  });

  it('classic, analog and elegant draw no month or year on a square', () => {
    for (const face of ['classic', 'modern', 'ring'] as const) {
      const { container } = show('2x2', 'en', { face });
      expect(container.textContent).not.toMatch(/Jul|2026/);
      cleanup();
    }
  });

  it('elegant: the day and weekday stay where they are set at 9 px or more and go whole under that', () => {
    // they are 8.5 of the face's 100 units, so 9 px needs a 106 px box
    measured(106);
    expect(svgTexts(show('2x2', 'en', { face: 'ring' }).container)).toEqual(['14', '05', '15 Wed']);
    cleanup();
    vi.restoreAllMocks();
    measured(105);
    expect(svgTexts(show('2x2', 'ar', { face: 'ring' }).container)).toEqual(['14', '05']);
  });

  it('elegant keeps the day and short weekday under the time', () => {
    const { container } = show('2x2', 'en', { face: 'ring' });
    expect(container.querySelector('[data-part="month-year"]')).toBeNull();
    expect(svgTexts(container)).toContain('15 Wed');
  });
});

describe('clock options: Show switches that cannot change the card', () => {
  const t = (key: string) => (en as Record<string, string>)[key] ?? key;
  const part = (face: ClockOptions['face'], box?: { w: number; h: number; width: number; height: number }) =>
    render(<ClockOptionsPart value={{ ...DEFAULT_OPTIONS, face }} onChange={vi.fn()} t={t} language="en" box={box} />);
  const switches = () =>
    ['weekday', 'day', 'month', 'year'].map((key) => document.getElementById(`clock-show${key[0]?.toUpperCase()}${key.slice(1)}`));
  const roomy = { w: 2, h: 2, width: 132, height: 132 };

  it('all stay on where the box is not known, in a rectangle, and for digital with room', () => {
    for (const [face, box] of [
      ['classic', undefined],
      ['classic', { w: 2, h: 4, width: 132, height: 268 }],
      ['modern', { w: 4, h: 2, width: 268, height: 132 }],
      ['digital', roomy],
    ] as const) {
      part(face, box);
      for (const node of switches()) expect(node).not.toBeDisabled();
      expect(screen.queryByText('The date shows on wider sizes.')).toBeNull();
      cleanup();
    }
  });

  it('classic and analog squares disable all four, with the hint', () => {
    for (const face of ['classic', 'modern'] as const) {
      part(face, roomy);
      for (const node of switches()) expect(node).toBeDisabled();
      expect(screen.getByText('The date shows on wider sizes.')).toBeInTheDocument();
      cleanup();
    }
  });

  it('an Arabic digital square with room for day and month only disables just the year', () => {
    render(
      <ClockOptionsPart
        value={{ ...DEFAULT_OPTIONS, face: 'digital' }}
        onChange={vi.fn()}
        t={t}
        language="ar"
        box={{ w: 2, h: 2, width: 100, height: 100 }}
      />,
    );
    const [weekday, day, month, year] = switches();
    expect(weekday).not.toBeDisabled();
    expect(day).not.toBeDisabled();
    expect(month).not.toBeDisabled();
    expect(year).toBeDisabled();
  });

  it('a digital square under the readable size disables all four', () => {
    part('digital', { w: 2, h: 2, width: 80, height: 80 });
    for (const node of switches()) expect(node).toBeDisabled();
    expect(screen.getByText('The date shows on wider sizes.')).toBeInTheDocument();
  });

  it('an elegant square too small to read its day disables all four, with the hint', () => {
    part('ring', { w: 2, h: 2, width: 84, height: 84 });
    for (const node of switches()) expect(node).toBeDisabled();
    expect(screen.getByText('The date shows on wider sizes.')).toBeInTheDocument();
  });

  it('an elegant square keeps the weekday and day, and disables month and year', () => {
    part('ring', roomy);
    const [weekday, day, month, year] = switches();
    expect(weekday).not.toBeDisabled();
    expect(day).not.toBeDisabled();
    expect(month).toBeDisabled();
    expect(year).toBeDisabled();
  });

  it('liveShowKeys follows the same rule the card draws by', () => {
    expect(liveShowKeys('digital', { w: 2, h: 2, width: 0, height: 0 }, 'en')).toHaveLength(4);
    expect(liveShowKeys('digital', { w: 2, h: 2, width: 132, height: 132 }, 'en')).toHaveLength(4);
    expect(liveShowKeys('digital', { w: 2, h: 2, width: 132, height: 132 }, 'ar')).toHaveLength(4);
    expect(liveShowKeys('digital', { w: 2, h: 2, width: 100, height: 100 }, 'ar')).toEqual(['showWeekday', 'showDay', 'showMonth']);
    expect(liveShowKeys('digital', { w: 2, h: 2, width: 80, height: 80 }, 'ar')).toEqual([]);
    expect(liveShowKeys('ring', { w: 2, h: 2, width: 132, height: 132 }, 'en')).toEqual(['showWeekday', 'showDay']);
    expect(liveShowKeys('ring', { w: 2, h: 2, width: 84, height: 84 }, 'en')).toEqual([]);
    expect(liveShowKeys('ring', { w: 2, h: 4, width: 84, height: 172 }, 'en')).toHaveLength(4);
  });

  it('the hint has an Arabic wording', () => {
    expect((ar as Record<string, string>)['card.clock.show.hint']).toBe('يظهر التاريخ في الأحجام الأعرض.');
  });
});

describe('clock card: place and second hand', () => {
  it("keeps the picked city: Basra stays Basra and its zone is Baghdad's", () => {
    const options = { ...DEFAULT_OPTIONS, place: 'basra' };
    expect(readOptions(options).place).toBe('basra');
    expect(zoneOf(options)).toBe('Asia/Baghdad');
    const t = (key: string) => (en as Record<string, string>)[key] ?? key;
    render(<ClockOptionsPart value={options} onChange={vi.fn()} t={t} language="en" />);
    expect(document.getElementById('clock-zone')).toHaveTextContent('Basra');
  });

  it('an old stored zone upgrades to the first city with that zone, else the device', () => {
    expect(OPTIONS_VERSION).toBe(3);
    expect(upgradeOptions({ ...DEFAULT_OPTIONS, timeZone: 'Asia/Baghdad' }, 1).place).toBe('baghdad');
    expect(upgradeOptions({ face: 'ring', timeZone: 'Asia/Tokyo' }, 1)).toEqual({ ...DEFAULT_OPTIONS, face: 'ring', place: 'tokyo' });
    expect(upgradeOptions({ timeZone: 'device' }, 1).place).toBe('device');
    expect(upgradeOptions({ timeZone: 'Nowhere/Land' }, 1).place).toBe('device');
    expect(upgradeOptions({ place: 'basra' }, 2).place).toBe('basra');
    expect(upgradeOptions({ face: 'ring', place: 'basra' }, 2)).toEqual({
      ...DEFAULT_OPTIONS,
      face: 'ring',
      place: 'basra',
      faceColor: '',
    });
  });

  it('the second hand glides into the next second only; a return after 30 s lands at once', () => {
    expect(secondHandTransition(100, 101, true)).toBe('transform 1s linear');
    expect(secondHandTransition(100, 100, true)).toBe('transform 1s linear');
    expect(secondHandTransition(100, 130, true)).toBe('none');
    expect(secondHandTransition(130, 100, true)).toBe('none');
    expect(secondHandTransition(100, 101, false)).toBe('none');
  });

  it('a long gap in the rendered card turns the transition off, then the next second glides again', () => {
    const { container } = show('2x2', 'en', { face: 'classic' });
    const hand = () => container.querySelector<HTMLElement>('[data-hand="second"]');
    act(() => {
      vi.setSystemTime(new Date(2026, 6, 15, 14, 5, 50));
      vi.advanceTimersByTime(1000);
    });
    expect(hand()?.style.transition).toBe('none');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(hand()?.style.transition).toContain('1s');
  });
});

describe('clock card: ring face', () => {
  it('splits hours and minutes, shows the day and short weekday, and fills the arc with the seconds', () => {
    const { container } = show('2x2', 'en', { face: 'ring' });
    expect(svgTexts(container)).toEqual(['14', '05', '15 Wed']);
    expect(container.querySelectorAll('svg line').length).toBe(1);
    expect(container.querySelector('[data-arc]')?.getAttribute('data-arc')).toBe('20');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(container.querySelector('[data-arc]')?.getAttribute('data-arc')).toBe('21');
  });

  it('12-hour shows the marker; day, weekday, month and year can be left out', () => {
    const { container } = show('2x2', 'en', {
      face: 'ring',
      hour12: true,
      showWeekday: false,
      showDay: false,
      showMonth: false,
      showYear: false,
    });
    expect(svgTexts(container)).toEqual(['2', '05', 'PM']);
  });

  it('Arabic weekday is the Arabic name', () => {
    const { container } = show('2x2', 'ar', { face: 'ring' });
    expect(container.textContent).toContain('الأربعاء');
  });
});

describe('clock card: words and contract', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it('declares its options, free resizing from 2x2 to 6x12 starting as a 2x4 rectangle, and no outside address', () => {
    expect(card.id).toBe('clock');
    expect(card.sizes).toEqual([]);
    expect(card.freeResize).toEqual({
      minW: 2,
      maxW: 6,
      minH: 2,
      maxH: 12,
      ratios: [
        { w: 1, h: 1 },
        { w: 1, h: 2 },
        { w: 2, h: 1 },
      ],
    });
    expect(card.startSize).toEqual({ w: 2, h: 4 });
    expect(card.outside).toEqual([]);
    expect((card as { options?: { defaults: unknown } }).options?.defaults).toEqual(DEFAULT_OPTIONS);
  });
});

describe('clock card: AM/PM switch (FT-W3)', () => {
  afterEach(cleanup);

  it.each([
    ['digital', true],
    ['ring', true],
    ['classic', false],
    ['modern', false],
  ] as const)('%s face: AM/PM switch shown is %s', (face, shown) => {
    const t = (key: string) => (en as Record<string, string>)[key] ?? key;
    render(<ClockOptionsPart value={{ ...DEFAULT_OPTIONS, face }} onChange={vi.fn()} t={t} language="en" />);
    expect(!!document.getElementById('clock-hour12')).toBe(shown);
  });
});

describe('clock card: face background', () => {
  const pale = 'rgb(var(--palette-blue-soft))';

  it('keeps only the swatch values the picker stores', () => {
    expect(readOptions({ faceColor: pale }).faceColor).toBe(pale);
    expect(readOptions({ faceColor: 'color-mix(in srgb, rgb(var(--primary-text)) 20%, rgb(var(--background)))' }).faceColor).not.toBe('');
    expect(readOptions({ faceColor: 'red; background: url(x)' }).faceColor).toBe('');
    expect(readOptions({ faceColor: 'transparent' }).faceColor).toBe('');
  });

  it.each(['digital', 'classic', 'modern', 'ring'] as const)('%s draws its own background, and the picked colour replaces it', (face) => {
    const own = show('2x2', 'en', { face });
    expect(own.container.querySelector('[data-dial="own"]')).not.toBeNull();
    cleanup();
    const picked = show('2x2', 'en', { face, faceColor: pale });
    const dial = picked.container.querySelector<SVGElement>('[data-dial="colour"]');
    expect(dial?.style.fill).toBe(pale);
  });

  it.each(['digital', 'classic', 'modern', 'ring'] as const)('%s paints its own background with Fenix colour classes', (face) => {
    const { container } = show('2x2', 'en', { face });
    const own = container.querySelector('[data-dial="own"]')?.getAttribute('class') ?? '';
    expect(own).toContain(face === 'modern' ? 'fill-text' : 'fill-cards-surface');
    expect(container.innerHTML).not.toMatch(/(fill|stroke)-(card|foreground|muted-foreground)\b/);
  });

  it('the rectangle draws one backdrop behind the face and the information, coloured by the pick', () => {
    const { container } = show('2x4', 'en', { face: 'digital', faceColor: pale });
    expect(container.querySelectorAll('[data-part="backdrop"]').length).toBe(1);
    expect(container.querySelectorAll('[data-dial]').length).toBe(1);
    expect(container.querySelector<SVGElement>('[data-part="backdrop"] rect')?.style.fill).toBe(pale);
  });

  it.each(['digital', 'classic', 'modern', 'ring'] as const)(
    '%s draws no fill under the transparent surface, in a square and a rectangle',
    (face) => {
      for (const size of ['2x2', '2x4']) {
        const { container } = show(size, 'en', { face, faceColor: pale }, { surface: 'transparent' });
        expect(container.querySelector('[data-part="backdrop"]')).toBeNull();
        expect(container.querySelector('[data-dial]')).toBeNull();
        expect(container.querySelector('svg .drop-shadow-sm, svg.drop-shadow-sm')).toBeNull();
        expect(container.querySelector('svg')).not.toBeNull();
        cleanup();
      }
    },
  );

  it('the Default surface shows the backdrop', () => {
    const { container } = show('2x4', 'en', { face: 'digital' }, { surface: 'default' });
    expect(container.querySelector('[data-part="backdrop"]')).not.toBeNull();
  });

  it.each(['digital', 'classic', 'modern', 'ring'] as const)('%s uses the surface colour as its fill, over its own face colour', (face) => {
    const surfaceColor = 'rgb(var(--palette-rose-soft))';
    const { container } = show('2x2', 'en', { face, faceColor: pale }, { surface: 'color', surfaceColor });
    expect(container.querySelector<SVGElement>('[data-dial="colour"]')?.style.fill).toBe(surfaceColor);
  });

  it('the options store the picked swatch and offer the face as a select', () => {
    const t = (key: string) => (en as Record<string, string>)[key] ?? key;
    const onChange = vi.fn();
    render(<ClockOptionsPart value={DEFAULT_OPTIONS} onChange={onChange} t={t} language="en" />);
    expect(document.getElementById('clock-face')).toHaveTextContent('Digital');
    act(() => {
      screen.getAllByRole('radio')[1]?.click();
    });
    const next = onChange.mock.calls[0]?.[0] as ClockOptions;
    expect(next.faceColor).not.toBe('');
    expect(readOptions(next).faceColor).toBe(next.faceColor);
  });
});

describe('clock card: wide rectangle', () => {
  it('decides the shape from the box: two squares wide or more is the wide rectangle', () => {
    expect(isWide(4, 2)).toBe(true);
    expect(isWide(6, 3)).toBe(true);
    expect(isWide(3, 2)).toBe(false);
    expect(isWide(2, 4)).toBe(false);
  });

  it.each(['digital', 'classic', 'modern', 'ring'] as const)(
    '%s: the face beside the weekday, the dates and the city on one backdrop',
    (face) => {
      const { container } = show('4x2', 'en', { face, place: 'tokyo' });
      expect(container.querySelector('[data-shape="wide"]')).not.toBeNull();
      expect(container.querySelectorAll('[data-part="backdrop"]').length).toBe(1);
      expect(container.querySelector(`[data-face="${face}"]`)).not.toBeNull();
      expect(screen.getByText('Wednesday')).toBeInTheDocument();
      expect(screen.getByText('July 15, 2026')).toBeInTheDocument();
      expect(screen.getByText(/Safar 1, 1448/)).toBeInTheDocument();
      expect(screen.getByText('Tokyo')).toBeInTheDocument();
    },
  );

  it('the digital face beside the information has no short date of its own', () => {
    show('4x2', 'en');
    expect(screen.queryByText('Wed, Jul 15')).toBeNull();
  });
});

describe('the right-click menu on stored options that are not well formed', () => {
  it('reads a missing or odd value as the defaults', () => {
    for (const options of [undefined, null, 'x', { face: 'nope', hour12: 'yes' }]) {
      const items = clockMenu(
        { options, t: (key: string) => key } as unknown as Parameters<typeof clockMenu>[0],
        { setOptions: vi.fn() } as unknown as Parameters<typeof clockMenu>[1],
      );
      const check = items.find((item) => item.type === 'check');
      expect(check?.type === 'check' ? check.checked : undefined).toBe(DEFAULT_OPTIONS.hour12);
    }
  });
});
