import { MotionProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace } from '../../platform/cards/CardFace';
import type { CardBox } from '../../platform/cards/types';
import { card } from './card';
import { prayerDay } from './compute';
import { prayerMenu } from './menu';
import { METHOD_IDS, type MethodId, PRAYER_OPTIONS_DEFAULTS, type PrayerOptions } from './options';
import { PrayerOptionsPart } from './PrayerOptionsPart';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
type Lang = keyof typeof words;

function show(size: string, lang: Lang = 'en', options: PrayerOptions = PRAYER_OPTIONS_DEFAULTS, box: Partial<CardBox> = {}) {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const t = (key: string) => (words[lang] as Record<string, string>)[key] ?? key;
  return render(card.render({ w, h, size, t, language: lang, options, id: 'prayer-times', ...box }));
}

/** A 6x2 column's words, without its hidden scene (whose motion rules are text too). */
function shownText(item: HTMLElement) {
  return [...item.children]
    .filter((child) => child.getAttribute('aria-hidden') !== 'true')
    .map((child) => child.textContent)
    .join('')
    .replace(/\s+/g, ' ');
}

/** The 6x2 scenes in column order, as `prayer:motion:fill`. */
function scenes() {
  return [...document.body.querySelectorAll('[data-prayer-scene]')].map(
    (scene) => `${scene.getAttribute('data-prayer-scene')}:${scene.getAttribute('data-sky-motion')}:${scene.getAttribute('data-sky-fill')}`,
  );
}

// Baghdad, Wednesday 15 July 2026 (UTC+3). Expected times computed with adhan itself (4.4.6), Baghdad 33.3152, 44.3661.
// Sunrise 05:04 and Maghrib 19:13 are the same for every method; they sit in the plausible range for a Baghdad summer.
// Fajr is 03:14 to 03:26 in mid-July (04:00 to 05:30 is a winter or spring range, not July).
const EXPECTED: Record<MethodId, { shafi: string[]; hanafi: string[] }> = {
  'muslim-world-league': {
    shafi: ['03:24', '05:04', '12:10', '15:52', '19:13', '20:46'],
    hanafi: ['03:24', '05:04', '12:10', '17:05', '19:13', '20:46'],
  },
  egyptian: {
    shafi: ['03:14', '05:04', '12:10', '15:52', '19:13', '20:49'],
    hanafi: ['03:14', '05:04', '12:10', '17:05', '19:13', '20:49'],
  },
  'umm-al-qura': {
    shafi: ['03:21', '05:04', '12:09', '15:52', '19:13', '20:43'],
    hanafi: ['03:21', '05:04', '12:09', '17:05', '19:13', '20:43'],
  },
  karachi: {
    shafi: ['03:24', '05:04', '12:10', '15:52', '19:13', '20:52'],
    hanafi: ['03:24', '05:04', '12:10', '17:05', '19:13', '20:52'],
  },
  tehran: { shafi: ['03:26', '05:04', '12:09', '15:52', '19:33', '20:27'], hanafi: ['03:26', '05:04', '12:09', '17:05', '19:33', '20:27'] },
  'iraq-shia': {
    shafi: ['03:37', '05:04', '12:09', '15:52', '19:30', '20:27'],
    hanafi: ['03:37', '05:04', '12:09', '17:05', '19:30', '20:27'],
  },
  'iraq-sunni': {
    shafi: ['03:24', '05:03', '12:14', '15:55', '19:16', '20:46'],
    hanafi: ['03:24', '05:03', '12:14', '17:08', '19:16', '20:46'],
  },
};

const NAMES_EN = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const NAMES_AR = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];

function at(iso: string) {
  vi.setSystemTime(new Date(iso));
}

/** A lazy card face is fetched on its first draw and is ready at once after that: draw it once so the tests below read it straight away. */
beforeAll(async () => {
  show('2x1');
  await waitFor(() => expect(document.body.querySelector('[class*="skeletons-bg"]')).toBeNull());
  cleanup();
});

beforeEach(() => {
  vi.useFakeTimers();
  // 13:00 in Baghdad: the next prayer is Asr.
  at('2026-07-15T10:00:00Z');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('prayer times card: the times', () => {
  it('has a table entry for every method the card offers', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...METHOD_IDS].sort());
  });

  for (const method of METHOD_IDS) {
    for (const school of ['shafi', 'hanafi'] as const) {
      it(`6x1 shows ${method} with the ${school} Asr school`, () => {
        show('6x1', 'en', { ...PRAYER_OPTIONS_DEFAULTS, method, school });
        const items = within(screen.getByRole('list')).getAllByRole('listitem');
        const shown = items.map((item) => item.textContent);
        // The Iraqi methods ignore the stored school: their Asr is the standard shadow one.
        const asked = method === 'iraq-shia' || method === 'iraq-sunni' ? 'shafi' : school;
        const expected = EXPECTED[method][asked].map((time, i) => `${NAMES_EN[i]}${time}`);
        expect(shown).toEqual(expected);
      });
    }
  }

  it('the defaults are Iraq Shia (Jafari) and Shafi’i', () => {
    expect(PRAYER_OPTIONS_DEFAULTS).toEqual({
      method: 'iraq-shia',
      school: 'shafi',
      reminders: {
        on: false,
        minutesBefore: 10,
        prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
        sound: true,
        notify: false,
        atPrayer: 'nothing',
        muezzin: 'standard-1',
        volume: 70,
      },
    });
    expect(card.options?.defaults).toEqual(PRAYER_OPTIONS_DEFAULTS);
  });
});

describe('prayer times card: sizes', () => {
  it('2x1 shows the next prayer and its countdown', () => {
    show('2x1');
    expect(screen.getByText('Asr')).toBeInTheDocument();
    expect(screen.getByText('15:52')).toBeInTheDocument();
    expect(screen.getByText('in 2 hr 52 min')).toBeInTheDocument();
    expect(screen.queryByText('Fajr')).toBeNull();
  });

  it('2x1 counts in minutes under an hour and ticks each minute', () => {
    at('2026-07-15T12:30:00Z');
    show('2x1');
    expect(screen.getByText('in 22 min')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('in 21 min')).toBeInTheDocument();
  });

  it('6x1 marks the next one only', () => {
    show('6x1');
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.filter((item) => item.getAttribute('aria-current') === 'true').map((item) => item.textContent)).toEqual(['Asr15:52']);
  });

  it('6x2 shows one column per prayer, the next one marked with the time left under it', () => {
    show('6x2');
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((item) => shownText(item))).toEqual([
      'Fajr03:37',
      'Sunrise05:04',
      'Dhuhr12:09',
      'Asr15:52in 2 hr 52 min',
      'Maghrib19:30',
      'Isha20:27',
    ]);
    expect(items.filter((item) => item.getAttribute('aria-current') === 'true').map((item) => shownText(item))).toEqual([
      'Asr15:52in 2 hr 52 min',
    ]);
    expect(screen.queryByText(/^Next/)).toBeNull();
  });

  it('6x2 draws a hidden sky per prayer, and only the current one (Dhuhr at 13:00) moves', () => {
    show('6x2');
    expect(scenes()).toEqual([
      'fajr:still:sky',
      'sunrise:still:sky',
      'dhuhr:moving:sky',
      'asr:still:sky',
      'maghrib:still:sky',
      'isha:still:sky',
    ]);
    for (const scene of document.body.querySelectorAll('[data-prayer-scene]')) expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.querySelectorAll('style')).toHaveLength(1);
  });

  it('6x2 holds still in a preview and under reduced motion', () => {
    show('6x2', 'en', PRAYER_OPTIONS_DEFAULTS, { preview: true });
    expect(scenes().every((scene) => scene.includes(':still:'))).toBe(true);
    cleanup();
    render(
      <MotionProvider motion="off">
        {card.render({
          w: 6,
          h: 2,
          size: '6x2',
          t: (key) => (en as Record<string, string>)[key] ?? key,
          language: 'en',
          options: PRAYER_OPTIONS_DEFAULTS,
          id: 'prayer-times',
        })}
      </MotionProvider>,
    );
    expect(scenes().every((scene) => scene.includes(':still:'))).toBe(true);
    expect(document.body.querySelector('svg style')).toBeNull();
  });

  it('6x2 draws no sky fill under the Transparent and Colour surfaces', () => {
    for (const surface of ['transparent', 'color'] as const) {
      show('6x2', 'en', PRAYER_OPTIONS_DEFAULTS, { surface });
      expect(scenes().every((scene) => scene.endsWith(':none'))).toBe(true);
      expect(document.body.querySelector('[data-prayer-scene] [class*="bg-linear"]')).toBeNull();
      cleanup();
    }
    show('6x2', 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'solid' });
    expect(scenes().every((scene) => scene.endsWith(':sky'))).toBe(true);
  });

  it('a box the card does not offer is drawn as the nearest offered size, so it is filled', () => {
    show('6x4');
    expect(document.body.querySelectorAll('[data-prayer-scene]')).toHaveLength(6);
    cleanup();
    show('4x1');
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(document.body.querySelector('[data-prayer-scene]')).toBeNull();
    cleanup();
    show('3x1');
    expect(screen.queryByText('Fajr')).toBeNull();
  });

  it('offers exactly 2x1, 6x1 and 6x2, starting at 6x1', () => {
    expect(card.sizes).toEqual([
      { w: 2, h: 1 },
      { w: 6, h: 1 },
      { w: 6, h: 2 },
    ]);
    expect(card.startSize).toEqual({ w: 6, h: 1 });
  });

  it('after Isha the next prayer is tomorrow’s Fajr', () => {
    at('2026-07-15T18:30:00Z'); // 21:30 in Baghdad
    show('2x1');
    expect(screen.getByText('Fajr')).toBeInTheDocument();
    expect(screen.getByText('03:38')).toBeInTheDocument();
    expect(screen.getByText('in 6 hr 8 min')).toBeInTheDocument();
    cleanup();
  });

  it('after Isha 6x1 shows tomorrow’s Fajr, marked as the next one', () => {
    at('2026-07-15T18:30:00Z'); // 21:30 in Baghdad
    show('6x1');
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.filter((item) => item.getAttribute('aria-current') === 'true').map((item) => item.textContent)).toEqual(['Fajr03:38']);
  });

  it('after Isha the 6x2 Fajr column shows tomorrow’s time and the time left, and Isha’s night moves', () => {
    at('2026-07-15T18:30:00Z'); // 21:30 in Baghdad
    show('6x2');
    const marked = screen.getAllByRole('listitem').filter((item) => item.getAttribute('aria-current') === 'true');
    expect(marked.map((item) => shownText(item))).toEqual(['Fajr03:38in 6 hr 8 min']);
    expect(scenes().filter((scene) => scene.includes(':moving:'))).toEqual(['isha:moving:sky']);
  });

  it('before Fajr the current prayer is last night’s Isha', () => {
    at('2026-07-14T23:00:00Z'); // 02:00 in Baghdad
    show('6x2');
    expect(scenes().filter((scene) => scene.includes(':moving:'))).toEqual(['isha:moving:sky']);
  });
});

describe('prayer times card: the card face under each surface', () => {
  const surface = () => document.querySelector<HTMLElement>('[data-part="surface"]');
  const pick = 'rgb(var(--palette-rose-soft))';

  it('the face carries no data-fill attribute: Fenix gives [data-fill] a 240px minimum height that would stretch a one-row card', () => {
    show('6x1', 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'default' });
    expect(surface()?.hasAttribute('data-fill')).toBe(false);
  });

  it.each(['2x1', '6x1', '6x2'])('%s: Default draws its own face, filled and washed with the day’s light', (size) => {
    expect(card.face).toBe('none');
    show(size, 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'default' });
    expect(surface()?.dataset.surfaceFill).toBe('own');
    expect(surface()?.className).toMatch(/\bbg-cards-surface\b/);
    expect(surface()?.className).toMatch(size === '6x2' ? /rounded-cards-2xl/ : /rounded-cards-3xl/);
    expect(document.querySelector<HTMLElement>('[data-part="wash"]')?.style.backgroundImage).toMatch(/palette-.*-soft/);
  });

  it.each(['2x1', '6x1', '6x2'])('%s: Transparent keeps only the outline, with no fill and no wash', (size) => {
    show(size, 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'transparent' });
    expect(surface()?.dataset.surfaceFill).toBe('none');
    expect(surface()?.className).not.toMatch(/\bbg-|shadow-/);
    expect(surface()?.style.backgroundColor).toBe('');
    expect(document.querySelector('[data-part="wash"]')).toBeNull();
  });

  it.each(['2x1', '6x1', '6x2'])('%s: Colour fills the face with the picked colour instead of its own fill', (size) => {
    show(size, 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'color', surfaceColor: pick });
    expect(surface()?.dataset.surfaceFill).toBe('colour');
    expect(surface()?.style.backgroundColor).toBe(pick);
    expect(document.querySelector('[data-part="wash"]')).toBeNull();
  });

  it('Solid draws no face of its own and sits in the platform Card', () => {
    const t = (key: string) => (en as Record<string, string>)[key] ?? key;
    render(
      <CardFace face={card.face} surface="solid">
        {card.render({
          w: 6,
          h: 1,
          size: '6x1',
          t,
          language: 'en',
          options: PRAYER_OPTIONS_DEFAULTS,
          id: 'prayer-times',
          surface: 'solid',
        })}
      </CardFace>,
    );
    expect(document.querySelector('[data-slot="card"]')).not.toBeNull();
    expect(surface()).toBeNull();
  });

  it('the light runs in reading order: right to left in Arabic', () => {
    show('6x1', 'ar');
    expect(document.querySelector<HTMLElement>('[data-part="wash"]')?.style.backgroundImage).toMatch(/^linear-gradient\(to left/);
  });
});

describe('prayer times card: words', () => {
  it('shows the six names in Arabic', () => {
    show('6x1', 'ar');
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((item) => item.textContent?.replace(/[\d:]/g, ''))).toEqual(NAMES_AR);
  });

  it('has the same keys in both languages', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });
});

describe('prayer times options part', () => {
  const t = (key: string) => (en as Record<string, string>)[key] ?? key;

  const mwl = { ...PRAYER_OPTIONS_DEFAULTS, method: 'muslim-world-league' } as const;

  it('changes the Asr school', () => {
    const onChange = vi.fn();
    render(<PrayerOptionsPart value={mwl} onChange={onChange} t={t} language="en" />);
    fireEvent.click(screen.getByRole('radio', { name: 'Hanafi' }));
    expect(onChange).toHaveBeenCalledWith({ ...mwl, school: 'hanafi' });
  });

  it('shows the Asr school for a general method and hides it for both Iraqi ones', () => {
    render(<PrayerOptionsPart value={mwl} onChange={vi.fn()} t={t} language="en" />);
    expect(screen.getByText('Asr school')).toBeInTheDocument();
    cleanup();
    for (const method of ['iraq-shia', 'iraq-sunni'] as const) {
      render(<PrayerOptionsPart value={{ ...mwl, method }} onChange={vi.fn()} t={t} language="en" />);
      expect(screen.queryByText('Asr school')).toBeNull();
      expect(screen.queryByRole('radio', { name: 'Hanafi' })).toBeNull();
      cleanup();
    }
  });

  it('the Iraqi Asr is the same whatever school is stored', () => {
    for (const method of ['iraq-shia', 'iraq-sunni'] as const) {
      const asr = (school: 'shafi' | 'hanafi') =>
        prayerDay(
          { latitude: 33.3152, longitude: 44.3661 },
          new Date(),
          { ...PRAYER_OPTIONS_DEFAULTS, method, school },
          'Asia/Baghdad',
        ).list[3]?.time.getTime();
      expect(asr('hanafi')).toBe(asr('shafi'));
    }
  });

  it('shows the values but does not change them when locked', () => {
    const onChange = vi.fn();
    render(<PrayerOptionsPart value={mwl} onChange={onChange} t={t} language="en" locked />);
    fireEvent.click(screen.getByRole('radio', { name: 'Hanafi' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Shafi’i' })).toBeChecked();
  });
});

describe('prayer times card: the countdown wording', () => {
  // Asr is at 15:52 Baghdad (12:52Z); each case sets "now" so the gap is exact.
  const asr = Date.parse('2026-07-15T12:52:00Z');
  const countdownAt = (minutes: number, lang: Lang) => {
    vi.setSystemTime(new Date(asr - minutes * 60_000));
    show('2x1', lang);
    const text = screen.getByText(/^(in|بعد) /).textContent;
    cleanup();
    return text?.replace(/\s+/g, ' ');
  };

  it('Arabic: the short form with the Arabic unit words and Western digits', () => {
    expect([1, 2, 11, 59].map((m) => countdownAt(m, 'ar'))).toEqual(['بعد دقيقة', 'بعد دقيقتين', 'بعد 11 دقيقة', 'بعد 59 دقيقة']);
    expect(countdownAt(60, 'ar')).toBe('بعد ساعة');
    expect(countdownAt(173, 'ar')).toBe('بعد ساعتين و53 دقيقة');
  });

  it('English: "in 53 min" under an hour, "in 2 hr 53 min" over it, "in 1 hr" on the hour, never a bare "M" or "H"', () => {
    expect(countdownAt(1, 'en')).toBe('in 1 min');
    expect(countdownAt(11, 'en')).toBe('in 11 min');
    expect(countdownAt(53, 'en')).toBe('in 53 min');
    expect(countdownAt(60, 'en')).toBe('in 1 hr');
    expect(countdownAt(61, 'en')).toBe('in 1 hr 1 min');
    expect(countdownAt(173, 'en')).toBe('in 2 hr 53 min');
  });

  it('the visible text is short and the accessible name is the full form, in both languages', () => {
    vi.setSystemTime(new Date(asr - 173 * 60_000));
    show('2x1', 'en');
    expect(screen.getByRole('img', { name: 'in 2 hours 53 minutes' })).toHaveTextContent('in 2 hr 53 min');
    cleanup();
    show('2x1', 'ar');
    expect(screen.getByRole('img', { name: 'بعد ساعتين و53 دقيقة' })).toHaveTextContent('بعد ساعتين و53 دقيقة');
  });

  it('the long form agrees in number: one, two, few, many (Arabic) and one, other (English)', () => {
    const longAt = (minutes: number, lang: Lang) => {
      vi.setSystemTime(new Date(asr - minutes * 60_000));
      show('2x1', lang);
      const label = screen.getByText(/^(in|بعد) /).getAttribute('aria-label');
      cleanup();
      return label;
    };
    expect([1, 2, 5, 11].map((m) => longAt(m, 'ar'))).toEqual(['بعد دقيقة', 'بعد دقيقتين', 'بعد 5 دقائق', 'بعد 11 دقيقة']);
    expect([60, 120, 180].map((m) => longAt(m, 'ar'))).toEqual(['بعد ساعة', 'بعد ساعتين', 'بعد 3 ساعات']);
    expect(longAt(61, 'en')).toBe('in 1 hour 1 minute');
    expect(longAt(60, 'en')).toBe('in 1 hour');
  });

  it('the 2x1 countdown has its own line under the name and the time, never beside them', () => {
    show('2x1');
    const countdown = screen.getByRole('img', { name: /^in / }).parentElement as HTMLElement;
    expect(countdown).toHaveClass('truncate', 'whitespace-nowrap');
    expect(countdown).not.toHaveClass('shrink-0');
    expect(countdown.parentElement).toBe(screen.getByText('Asr').parentElement);
  });

  it('a box too small for a layout drops its secondary parts by its pixel size: the 2x1 time left, then name; the rows and columns their names', () => {
    show('2x1');
    expect(screen.getByRole('img', { name: /^in / }).parentElement).toHaveClass('[@container(max-height:3.9rem)]:hidden');
    expect(screen.getByText('Asr')).toHaveClass('[@container(max-height:2.9rem)]:sr-only');
    cleanup();
    show('6x1');
    expect(screen.getByText('Fajr')).toHaveClass('[@container(max-width:22.5rem)]:sr-only', '[@container(max-height:3.5rem)]:sr-only');
    cleanup();
    show('6x2');
    expect(screen.getByText('Fajr')).toHaveClass('[@container(max-width:22.5rem)]:sr-only');
    expect(screen.getAllByRole('listitem')[0]?.lastElementChild).toHaveClass('[@container(max-height:6.9rem)]:hidden');
  });

  it.each(['2x1', '6x1', '6x2'])('%s: the face is the size container and pads by its pixel size', (size) => {
    show(size);
    const root = document.querySelector<HTMLElement>('[data-part="surface"]')?.parentElement;
    expect(root).toHaveClass('[container-type:size]');
    expect(root?.lastElementChild?.className).toMatch(/\[@container\(min-width:/);
  });

  it('under Colour the passed times keep the default tone and the passed scenes are not dimmed', () => {
    show('6x2', 'en', PRAYER_OPTIONS_DEFAULTS, { surface: 'color', surfaceColor: '#f59e0b' });
    expect(document.body.querySelector('[data-prayer-scene].opacity-60')).toBeNull();
    expect(screen.getByText('Fajr')).not.toHaveClass('text-muted');
    cleanup();
    show('6x2');
    expect(document.body.querySelector('[data-prayer-scene].opacity-60')).not.toBeNull();
  });

  it('the 6x2 badge uses the same short form', () => {
    vi.setSystemTime(new Date(asr - 173 * 60_000));
    show('6x2', 'ar');
    expect(screen.getByText('بعد ساعتين و53 دقيقة')).toBeInTheDocument();
  });
});

describe('prayer times card: the Iraqi methods against published times', () => {
  const baghdad = { latitude: 33.3152, longitude: 44.3661 };
  const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hour12: false });
  const timesOn = (isoDate: string, method: MethodId) =>
    prayerDay(baghdad, new Date(`${isoDate}T09:00:00Z`), { ...PRAYER_OPTIONS_DEFAULTS, method, school: 'shafi' }, 'Asia/Baghdad').list.map(
      (moment) => hhmm.format(moment.time),
    );

  // Published by the Sunni Endowment (dws.gov.iq, its prayer-times service, read 2026-10-22): Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha.
  const SUNNI_PUBLISHED: Record<string, string[]> = {
    '2026-01-01': ['05:38', '07:05', '12:11', '14:51', '17:09', '18:29'],
    '2026-03-21': ['04:42', '06:04', '12:15', '15:41', '18:18', '19:33'],
    '2026-10-22': ['04:49', '06:12', '11:52', '14:59', '17:24', '18:39'],
    '2026-12-21': ['05:33', '07:01', '12:06', '14:44', '17:02', '18:23'],
  };
  for (const [date, published] of Object.entries(SUNNI_PUBLISHED)) {
    it(`Sunni Endowment on ${date}: within one minute of the published times`, () => {
      const ours = timesOn(date, 'iraq-sunni');
      const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
      for (const [i, time] of ours.entries()) expect(Math.abs(minutes(time) - minutes(published[i] as string))).toBeLessThanOrEqual(1);
    });
  }

  it('Sunni Endowment reproduces 1 January, 21 March and 21 December to the minute', () => {
    expect(timesOn('2026-01-01', 'iraq-sunni')).toEqual(SUNNI_PUBLISHED['2026-01-01']);
    expect(timesOn('2026-03-21', 'iraq-sunni')).toEqual(SUNNI_PUBLISHED['2026-03-21']);
    expect(timesOn('2026-12-21', 'iraq-sunni')).toEqual(SUNNI_PUBLISHED['2026-12-21']);
  });

  // Jafari (Leva, Qum) for Baghdad as AlAdhan's method 0 lists it (api.aladhan.com, read 2026-10-22). Asr is left out: AlAdhan's differs by 1 to 2 minutes.
  const JAFARI_ALADHAN: Record<string, string[]> = {
    '2026-01-15': ['05:49', '07:06', '12:12', '17:34', '18:25'],
    '2026-03-21': ['04:52', '06:05', '12:10', '18:30', '19:18'],
    '2026-07-15': ['03:37', '05:04', '12:09', '19:30', '20:27'],
    '2026-10-22': ['04:59', '06:12', '11:47', '17:37', '18:25'],
  };
  for (const [date, listed] of Object.entries(JAFARI_ALADHAN)) {
    it(`Jafari on ${date} matches the Leva times`, () => {
      const ours = timesOn(date, 'iraq-shia');
      expect([ours[0], ours[1], ours[2], ours[4], ours[5]]).toEqual(listed);
    });
  }
});

describe('a row too narrow for six times', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('6x1 keeps the next prayers whose times fit with a gap between them, whole', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(224);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: this.getAttribute('data-part') === 'time' ? 40 : 0, height: 0 } as DOMRect;
    });
    show('6x1');
    // 40 px times and an 8 px gap: five would need 232 px, four fit in 224
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'true');
  });
});

describe('the right-click menu on stored options that are not well formed', () => {
  it('reads missing options as the defaults', () => {
    for (const options of [undefined, null, 'x', { reminders: 3 }]) {
      const items = prayerMenu(
        { options, t: (key: string) => key } as unknown as Parameters<typeof prayerMenu>[0],
        { send: vi.fn() } as unknown as Parameters<typeof prayerMenu>[1],
      );
      expect(items.find((item) => item.id === 'test-reminder')).toBeDefined();
    }
  });
});
