import { TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardFace } from '../../platform/cards/CardFace';
import type { CardBox } from '../../platform/cards/types';
import { card } from './card';
import { gapBetween, splitGap } from './gap';
import { DEFAULT_OPTIONS, OPTIONS_VERSION, platformCity, type TimeGapOptions, upgradeOptions } from './options';
import { type CityText, listStep, listZoom, SMALL_LIST, smallListNarrow, wideLayout, ZOOMS, zoomFor } from './scale';
import { TimeGapCell } from './TimeGapCell';
import { TimeGapOptionsPart } from './TimeGapOptionsPart';
import { ROW_PX, TimeGapRow } from './TimeGapRow';
import ar from './words/ar.json';
import en from './words/en.json';

// The device sits in Baghdad (UTC+3, no DST) for every card test.
vi.mock('../../platform/places/places', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../platform/places/places')>()),
  deviceTimeZone: () => 'Asia/Baghdad',
}));

const words = { en, ar } as const;
type Lang = keyof typeof words;
const tOf = (lang: Lang) => (key: string) => (words[lang] as Record<string, string>)[key] ?? key;
/** Options holding these platform cities, in order. */
const opts = (...ids: string[]): TimeGapOptions => ({ cities: ids.flatMap((id) => platformCity(id) ?? []) });
const row0 = () => document.querySelector('[data-slot="time-gap-row"]');
const rows = () => document.querySelectorAll('[data-slot="time-gap-row"]');

/** A free-size box, 3 squares wide and `h` tall. */
function show(h: number, lang: Lang, options: TimeGapOptions = DEFAULT_OPTIONS, box: Partial<CardBox> = {}) {
  return render(card.render({ w: 3, h, size: undefined, t: tOf(lang), language: lang, options, id: 'time-gap', ...box }));
}

// Thursday 22 October 2026, 14:20 in Baghdad (11:20 UTC); London is on BST (UTC+1), New York on EDT (UTC-4).
const OCT = new Date('2026-10-22T11:20:00Z');
const at = (iso: string) => new Date(iso);

/** A lazy card face is fetched on its first draw and is ready at once after that: draw it once so the tests below read it straight away. */
beforeAll(async () => {
  show(3, 'en');
  await waitFor(() => expect(document.body.querySelector('[class*="skeletons-bg"]')).toBeNull());
  cleanup();
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(OCT);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('gapBetween', () => {
  it('half-hour zones: Tehran (+3:30) and Delhi (+5:30) against Baghdad (+3)', () => {
    expect(gapBetween(at('2026-01-15T12:00:00Z'), 'Asia/Tehran', 'Asia/Baghdad').minutes).toBe(30);
    expect(gapBetween(at('2026-01-15T12:00:00Z'), 'Asia/Kolkata', 'Asia/Baghdad').minutes).toBe(150);
    expect(gapBetween(at('2026-01-15T12:00:00Z'), 'Asia/Baghdad', 'Asia/Kolkata').minutes).toBe(-150);
  });

  it('daylight saving: London against Baghdad is 2 h in summer and 3 h in winter', () => {
    expect(gapBetween(at('2026-07-15T12:00:00Z'), 'Europe/London', 'Asia/Baghdad').minutes).toBe(-120);
    expect(gapBetween(at('2026-01-15T12:00:00Z'), 'Europe/London', 'Asia/Baghdad').minutes).toBe(-180);
  });

  it('across the date line the city is a day ahead or behind', () => {
    // 20:00 UTC on 14 Jan: Auckland (UTC+13) is already on the 15th; Honolulu (UTC-10) is still on the 14th.
    const instant = at('2026-01-14T20:00:00Z');
    expect(gapBetween(instant, 'Pacific/Auckland', 'Pacific/Honolulu')).toEqual({ minutes: 23 * 60, day: 1 });
    expect(gapBetween(instant, 'Pacific/Honolulu', 'Pacific/Auckland')).toEqual({ minutes: -23 * 60, day: -1 });
  });

  it('the same date gives day 0', () => {
    expect(gapBetween(OCT, 'Europe/London', 'Asia/Baghdad').day).toBe(0);
  });

  it('splits a gap into sign, hours and minutes', () => {
    expect(splitGap(-90)).toEqual({ sign: '−', hours: 1, minutes: 30 });
    expect(splitGap(180)).toEqual({ sign: '+', hours: 3, minutes: 0 });
  });
});

describe('time-gap card', () => {
  it('each picked city is one row with its time and gap, at every height', () => {
    for (const h of [1, 2, 3, 6]) {
      show(h, 'en');
      expect(rows()).toHaveLength(3);
      expect(screen.getByText('London')).toBeInTheDocument();
      expect(screen.getByText('New York')).toBeInTheDocument();
      expect(screen.getByText('−2 h')).toBeInTheDocument();
      expect(screen.getByText('+1 h')).toBeInTheDocument();
      expect(screen.getByText('−7 h')).toBeInTheDocument();
      expect(screen.getByText('12:20')).toBeInTheDocument();
      expect(screen.getByText('15:20')).toBeInTheDocument();
      expect(screen.getByText('07:20')).toBeInTheDocument();
      cleanup();
    }
  });

  it('lists all picked cities, eight included, one under the other, with a separator between rows', () => {
    const { container } = show(3, 'en', opts('london', 'dubai', 'new-york', 'paris', 'cairo', 'tehran', 'moscow', 'rome'));
    expect(rows()).toHaveLength(8);
    expect(container.querySelectorAll('[data-slot="separator"]')).toHaveLength(7);
  });

  it('is a free-size card: 3 to 20 wide, 1 to 9 high, whatever the cities', () => {
    expect(card.freeResize).toEqual({ minW: 3, maxW: 20, minH: 1, maxH: 9 });
    expect(card.startSize).toEqual({ w: 3, h: 3 });
  });

  it('three cities fit a 3-high card: rows carry no padding and 3 rows plus separators are shorter than 3 squares', () => {
    show(3, 'en');
    for (const row of rows()) expect((row as HTMLElement).style.minHeight).toBe(`${ROW_PX}px`);
    expect((row0() as HTMLElement).className).not.toMatch(/(^| )p[xy]?-/);
    expect(3 * ROW_PX + 2).toBeLessThanOrEqual(3 * 64 - 16);
  });

  it('a preview does not tick', () => {
    render(
      card.render({
        w: 3,
        h: 3,
        size: undefined,
        t: tOf('en'),
        language: 'en',
        options: opts('london'),
        id: 'time-gap',
        preview: true,
      }),
    );
    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(screen.getByText('12:20')).toBeInTheDocument();
  });

  it('shows "same time" and a half-hour gap', () => {
    show(3, 'en', opts('basra', 'tehran'));
    expect(screen.getByText('same time')).toBeInTheDocument();
    expect(screen.getByText('+30 min')).toBeInTheDocument();
  });

  it('Delhi is +2 h 30 from Baghdad', () => {
    show(3, 'en', opts('delhi'));
    expect(screen.getByText('+2 h 30 min')).toBeInTheDocument();
    expect(screen.getByText('16:50')).toBeInTheDocument();
  });

  it('daylight saving: London in a fixed summer and winter moment', () => {
    vi.setSystemTime(at('2026-07-15T12:00:00Z'));
    show(3, 'en', opts('london'));
    expect(screen.getByText('−2 h')).toBeInTheDocument();
    expect(screen.getByText('13:00')).toBeInTheDocument();
    cleanup();
    vi.setSystemTime(at('2026-01-15T12:00:00Z'));
    show(3, 'en', opts('london'));
    expect(screen.getByText('−3 h')).toBeInTheDocument();
    expect(screen.getByText('12:00')).toBeInTheDocument();
  });

  it('says yesterday when the city is still on the previous date', () => {
    vi.setSystemTime(at('2026-10-22T21:30:00Z')); // 00:30 on the 23rd in Baghdad; 17:30 on the 22nd in New York
    for (const h of [1, 3, 6]) {
      show(h, 'en', opts('new-york'));
      expect(screen.getByText('yesterday')).toBeInTheDocument();
      cleanup();
    }
  });

  it('says tomorrow for a city ahead across midnight', () => {
    vi.setSystemTime(at('2026-10-22T19:00:00Z')); // 22:00 in Baghdad; 04:00 on the 23rd in Tokyo
    show(3, 'en', opts('tokyo'));
    expect(screen.getByText('tomorrow')).toBeInTheDocument();
    expect(screen.getByText('04:00')).toBeInTheDocument();
  });

  it('Arabic names, words and Western digits, at every height', () => {
    for (const h of [1, 6]) {
      const { container } = show(h, 'ar', opts('london', 'basra'));
      expect(screen.getByText('لندن')).toBeInTheDocument();
      expect(screen.getByText('−2 س')).toBeInTheDocument();
      // The sign stays with its number: the whole gap sits in an ltr-isolated element.
      expect(screen.getByText('−2 س').tagName).toBe('BDI');
      expect(screen.getByText('−2 س')).toHaveAttribute('dir', 'ltr');
      expect(screen.getByText('الوقت نفسه')).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/[٠-٩]/);
      cleanup();
    }
  });

  it('renews on the next minute', () => {
    show(3, 'en', opts('london'));
    expect(screen.getByText('12:20')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('12:21')).toBeInTheDocument();
  });

  it('an empty list shows the empty state', () => {
    show(3, 'en', opts());
    expect(screen.getByText('No cities yet')).toBeInTheDocument();
  });

  it('keeps only known cities, once each', () => {
    show(3, 'en', opts('london', 'london', 'atlantis'));
    expect(rows()).toHaveLength(1);
  });
});

describe('time-gap options part', () => {
  function part(value: TimeGapOptions, locked = false) {
    const onChange = vi.fn();
    render(
      <TooltipProvider>
        <TimeGapOptionsPart value={value} onChange={onChange} t={tOf('en')} language="en" locked={locked} />
      </TooltipProvider>,
    );
    return onChange;
  }

  it('lists the picked cities and removes one', () => {
    const onChange = part(opts('london', 'dubai'));
    expect(screen.getByText('London')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove: London' }));
    expect(onChange).toHaveBeenCalledWith(opts('dubai'));
  });

  it('a locked copy cannot remove', () => {
    const onChange = part(opts('london'), true);
    const button = screen.getByRole('button', { name: 'Remove: London' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a locked copy cannot be reordered', () => {
    const onChange = part(opts('london', 'dubai'), true);
    const item = document.querySelector<HTMLElement>('[data-sortable-item="london"]');
    expect(item?.getAttribute('aria-disabled')).toBe('true');
    fireEvent.keyDown(item as HTMLElement, { key: ' ' });
    fireEvent.keyDown(item as HTMLElement, { key: 'ArrowDown' });
    expect(item?.hasAttribute('data-picked')).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('an unlocked copy can be reordered by keyboard', () => {
    const onChange = part(opts('london', 'dubai'));
    const item = document.querySelector<HTMLElement>('[data-sortable-item="london"]') as HTMLElement;
    fireEvent.keyDown(item, { key: ' ' });
    fireEvent.keyDown(item, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenCalledWith(opts('dubai', 'london'));
  });

  it('searches the internet as the visitor types and adds the chosen city with its zone and coordinates', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes('/v1/get') ? { ...GEO_BODY.results[0], name: 'سبرينغفيلد', admin1: 'إلينوي', country: 'الولايات المتحدة' } : GEO_BODY,
    }));
    vi.stubGlobal('fetch', fetchMock);
    const onChange = part(opts('london'));
    fireEvent.click(screen.getByRole('combobox', { name: 'Add a city' }));
    fireEvent.change(screen.getByPlaceholderText('Search any city'), { target: { value: 'sp' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(within(document.body).getByText('Springfield, Illinois, United States'));
    expect(onChange.mock.calls[0]?.[0].cities[1].name).toEqual({ en: 'Springfield' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('https://geocoding-api.open-meteo.com/v1/get?id=4250542&language=ar');
    const saved = onChange.mock.calls[1]?.[0];
    expect(saved.cities[1]).toEqual({
      id: 'geo-4250542',
      timeZone: 'America/Chicago',
      latitude: 39.80172,
      longitude: -89.64371,
      name: { en: 'Springfield', ar: 'سبرينغفيلد' },
      detail: { en: 'Illinois, United States', ar: 'إلينوي, الولايات المتحدة' },
    });
    vi.unstubAllGlobals();
  });
});

describe('time-gap options part: the other-language lookup', () => {
  it('changes only the looked-up city in the newest options, so a city removed meanwhile stays removed', async () => {
    let answer: () => void = () => undefined;
    const late = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/v1/get')) await late;
      return {
        ok: true,
        json: async () =>
          url.includes('/v1/get')
            ? { ...GEO_BODY.results[0], name: 'سبرينغفيلد', admin1: 'إلينوي', country: 'الولايات المتحدة' }
            : GEO_BODY,
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    const onChange = vi.fn();
    const view = render(
      <TooltipProvider>
        <TimeGapOptionsPart value={opts('london', 'dubai')} onChange={onChange} t={tOf('en')} language="en" locked={false} />
      </TooltipProvider>,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Add a city' }));
    fireEvent.change(screen.getByPlaceholderText('Search any city'), { target: { value: 'sp' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(301);
    });
    fireEvent.click(within(document.body).getByText('Springfield, Illinois, United States'));
    const added = onChange.mock.calls[0]?.[0] as TimeGapOptions;
    expect(added.cities.map((c) => c.id)).toEqual(['london', 'dubai', 'geo-4250542']);

    view.rerender(
      <TooltipProvider>
        <TimeGapOptionsPart
          value={{ cities: added.cities.filter((c) => c.id !== 'london') }}
          onChange={onChange}
          t={tOf('en')}
          language="en"
          locked={false}
        />
      </TooltipProvider>,
    );
    await act(async () => {
      answer();
      await vi.advanceTimersByTimeAsync(1);
    });
    const last = onChange.mock.lastCall?.[0] as TimeGapOptions;
    expect(last.cities.map((c) => c.id)).toEqual(['dubai', 'geo-4250542']);
    expect(last.cities[1]?.name).toEqual({ en: 'Springfield', ar: 'سبرينغفيلد' });
    vi.unstubAllGlobals();
  });
});

const GEO_BODY = {
  results: [
    {
      id: 4250542,
      name: 'Springfield',
      admin1: 'Illinois',
      country: 'United States',
      latitude: 39.80172,
      longitude: -89.64371,
      timezone: 'America/Chicago',
    },
    { id: 1, name: 'No zone', country: 'X', latitude: 1, longitude: 1 },
  ],
};

describe('searched city', () => {
  it('a searched city shows in the card, gap computed from its zone; the name falls back to the other language', () => {
    const chicago = { id: 'geo-1', timeZone: 'America/Chicago', latitude: 0, longitude: 0, name: { en: 'Springfield' }, detail: {} };
    show(3, 'ar', { cities: [chicago] });
    expect(screen.getByText('Springfield')).toBeInTheDocument();
    expect(screen.getByText('−8 س')).toBeInTheDocument(); // 06:20 in Chicago (CDT) against 14:20 in Baghdad
  });
});

describe('options upgrade', () => {
  it('version 1 city ids become cities with their zones; unknown ids are dropped', () => {
    const next = upgradeOptions({ cities: ['paris', 'atlantis', 'paris'] });
    expect(next.cities.map((c) => [c.id, c.timeZone])).toEqual([['paris', 'Europe/Paris']]);
    expect(next.cities[0]?.name.ar).toBeTruthy();
    expect(OPTIONS_VERSION).toBe(2);
  });

  it('a card with options it cannot read falls back to the defaults', () => {
    expect(upgradeOptions(null)).toEqual(DEFAULT_OPTIONS);
  });
});

describe('time-gap layout', () => {
  it('a card wider than 3 and than tall sets its cities side by side, with no meridian or gutter', () => {
    const { container } = show(2, 'en', DEFAULT_OPTIONS, { w: 8 });
    expect(rows()).toHaveLength(0);
    expect(container.querySelectorAll('[data-slot="time-gap-cell"]')).toHaveLength(3);
    expect(container.querySelector('[data-slot="scroll-area"]')).toHaveAttribute('data-orientation', 'horizontal');
    expect(container.querySelectorAll('[data-slot="separator"][data-orientation="vertical"]')).toHaveLength(2);
    expect(container.querySelector('[data-part="gutter"], [data-part="meridian"]')).toBeNull();
  });

  it('a 3-wide card, or one at least as tall as wide, keeps the vertical list', () => {
    const vertical = '[data-slot="scroll-area"][data-orientation="vertical"]';
    const { container } = show(2, 'en', DEFAULT_OPTIONS, { w: 3 });
    expect(container.querySelector(vertical)).not.toBeNull();
    cleanup();
    const tall = show(8, 'en', DEFAULT_OPTIONS, { w: 8 });
    expect(tall.container.querySelector(vertical)).not.toBeNull();
  });

  it('a city name never breaks inside a word', () => {
    show(3, 'en');
    const name = screen.getByText('London');
    expect(name.className).toMatch(/\bbreak-normal\b/);
    expect(name.className).not.toMatch(/break-words/);
  });

  it('wide cities are as wide as their words, gathered in the middle of the face, not stretched across it', () => {
    const { container } = show(2, 'en', DEFAULT_OPTIONS, { w: 16 });
    const cell = container.querySelector<HTMLElement>('[data-slot="time-gap-cell"]');
    expect(cell?.className).not.toMatch(/(^| )(flex-1|w-\d)/);
    expect(cell).toHaveClass('shrink-0', 'items-center');
    expect(cell?.parentElement).toHaveClass('m-auto');
  });

  it('the small list keeps its look: step 0 rows, gutter and rules as in three squares', () => {
    const { container } = show(3, 'en');
    expect((row0() as HTMLElement).className).toBe('flex snap-start items-center gap-2.5 min-w-0');
    expect(document.querySelector('[data-part="meridian"]')).toHaveClass('w-9');
    expect(document.querySelector('[data-part="gutter"]')).toHaveClass('w-9');
    expect(container.querySelector('[data-slot="separator"]')).toHaveClass('ms-9');
    expect(screen.getByText('London')).toHaveClass('text-xs');
  });

  it('3x1 hides the scrollbar thumb beside the time; taller boxes keep it', () => {
    const { container } = show(1, 'en');
    expect(container.querySelector('[data-slot="scroll-area"]')?.className).toMatch(/\[scrollbar-width:none\]/);
    cleanup();
    const taller = show(2, 'en');
    expect(taller.container.querySelector('[data-slot="scroll-area"]')?.className).not.toMatch(/scrollbar-width/);
  });

  it('3x1 leaves the row room: py-1 padding, rows as tall as the box, and the gap badge steps aside when the box is under 3.4 rem high', () => {
    show(1, 'en');
    const root = document.querySelector<HTMLElement>('[data-part="surface"]')?.parentElement;
    expect(root).toHaveClass('[container-type:size]');
    expect(root?.lastElementChild).toHaveClass('py-1');
    expect(row0()).toHaveClass('h-full', 'shrink-0');
    const badge = screen.getAllByRole('img', { name: /ahead of you|behind you|same time/i })[0];
    expect(badge?.closest('[class*="max-height:3.4rem"]')).not.toBeNull();
  });

  it('a box under 10 rem wide drops the meridian icon column and the gutter, so the name and time fit', () => {
    show(1, 'en');
    expect(document.querySelector('[data-part="meridian"]')).toHaveClass('[@container(max-width:9.9rem)]:hidden');
    expect(document.querySelector('[data-part="gutter"]')).toHaveClass('[@container(max-width:9.9rem)]:hidden');
  });

  it('the list is centred in the card height', () => {
    const { container } = show(6, 'en');
    expect(container.querySelector('[data-slot="scroll-area"]')?.className).toMatch(/justify-center/);
  });
});

describe('the card face under each surface', () => {
  const surface = () => document.querySelector<HTMLElement>('[data-part="surface"]');
  const pick = 'rgb(var(--palette-rose-soft))';

  it('the face carries no data-fill attribute: Fenix gives [data-fill] a 240px minimum height that would stretch the card', () => {
    show(3, 'en', DEFAULT_OPTIONS, { surface: 'default' });
    expect(surface()?.hasAttribute('data-fill')).toBe(false);
  });

  it('Default draws the card its own face: the filled tile, the day-to-night wash and the gutter, with no platform frame', () => {
    expect(card.face).toBe('none');
    show(3, 'en', DEFAULT_OPTIONS, { surface: 'default' });
    expect(surface()?.dataset.surfaceFill).toBe('own');
    expect(surface()?.className).toMatch(/\bbg-cards-surface\b/);
    expect(document.querySelector('[data-part="wash"]')).not.toBeNull();
    expect(document.querySelector('[data-part="gutter"]')).not.toBeNull();
    expect(document.querySelectorAll('[data-part="meridian"]')).toHaveLength(3);
  });

  it('Transparent keeps only the outline: no fill, no shadow, no wash, no gutter', () => {
    show(3, 'en', DEFAULT_OPTIONS, { surface: 'transparent' });
    expect(surface()?.dataset.surfaceFill).toBe('none');
    expect(surface()?.className).not.toMatch(/\bbg-|shadow-/);
    expect(surface()?.style.backgroundColor).toBe('');
    expect(document.querySelector('[data-part="wash"], [data-part="gutter"]')).toBeNull();
  });

  it('Colour fills the face with the picked colour instead of its own fill', () => {
    show(3, 'en', DEFAULT_OPTIONS, { surface: 'color', surfaceColor: pick });
    expect(surface()?.dataset.surfaceFill).toBe('colour');
    expect(surface()?.style.backgroundColor).toBe(pick);
    expect(surface()?.className).not.toMatch(/\bbg-cards-surface\b/);
    expect(document.querySelector('[data-part="wash"], [data-part="gutter"]')).toBeNull();
  });

  it('Solid draws no face of its own and sits in the platform Card', () => {
    render(
      <CardFace face={card.face} surface="solid">
        {card.render({
          w: 3,
          h: 3,
          size: undefined,
          t: tOf('en'),
          language: 'en',
          options: DEFAULT_OPTIONS,
          id: 'time-gap',
          surface: 'solid',
        })}
      </CardFace>,
    );
    expect(document.querySelector('[data-slot="card"]')).not.toBeNull();
    expect(surface()).toBeNull();
    expect(rows()).toHaveLength(3);
  });
});

describe('the meridian column where the words would not fit beside it', () => {
  const withNote: CityText[] = [
    { name: 'London', gap: '−2 h', note: null },
    { name: 'New York', gap: '−7 h', note: 'yesterday' },
  ];

  it('steps aside at 40 px squares with a 24 px gap (168 px), and stays at the usual 200 px', () => {
    expect(smallListNarrow(168, withNote)).toBe(true);
    expect(smallListNarrow(200, withNote)).toBe(false);
    expect(smallListNarrow(0, withNote)).toBe(false);
    expect(smallListNarrow(168, [{ name: 'Dubai', gap: '+1 h', note: null }])).toBe(false);
  });

  it('a 168 px list hides the gutter and the meridian, so "New York" keeps "yesterday" under it', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 168, height: 168 } as DOMRect);
    vi.setSystemTime(at('2026-10-22T02:00:00Z'));
    show(3, 'en');
    expect(document.querySelector('[data-part="gutter"]')).toHaveClass('hidden');
    for (const meridian of document.querySelectorAll('[data-part="meridian"]')) expect(meridian).toHaveClass('hidden');
    expect(screen.getByText('yesterday')).toBeInTheDocument();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe('the "yesterday" note in a narrow column', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is kept where it fits whole and left out where the column is narrower than it', () => {
    vi.setSystemTime(new Date('2026-10-22T22:00:00Z'));
    show(3, 'en');
    expect(screen.getAllByText('yesterday').length).toBeGreaterThan(0);
    cleanup();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(52);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(40);
    show(3, 'en');
    expect(screen.queryByText('yesterday')).toBeNull();
    expect(screen.getByText('New York')).toBeInTheDocument();
  });
});

const cityTexts = (...names: string[]): CityText[] => names.map((name) => ({ name, gap: '−3 h', note: null }));
const THREE = cityTexts('London', 'Dubai', 'New York');
const EIGHT = cityTexts('London', 'Dubai', 'New York', 'Tokyo', 'Paris', 'Cairo', 'Moscow', 'Los Angeles');
const SIZES = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'];
const rank = (size: string | undefined) => SIZES.indexOf(size ?? 'sm');

describe('type that grows with the box', () => {
  it('a wide face too short to stack puts each city on one line; unmeasured it goes by the squares', () => {
    expect(wideLayout(268, 64, THREE, 1).step.line).toBe(true);
    expect(wideLayout(0, 0, THREE, 1).step.line).toBe(true);
    expect(wideLayout(0, 0, THREE, 2).step.line).toBe(false);
  });

  it('a wide face grows the time with its height and width, up to the largest Fenix size', () => {
    const small = wideLayout(268, 132, THREE, 2);
    const wider = wideLayout(676, 132, THREE, 2);
    const large = wideLayout(1084, 200, THREE, 3);
    expect(rank(wider.step.time)).toBeGreaterThan(rank(small.step.time));
    expect(large.step.time).toBe('5xl');
    expect(large.slot).toBeUndefined();
  });

  it('cities that do not all fit take equal slots that fill the face exactly, so a scroll stop shows whole cities', () => {
    const { slot } = wideLayout(676, 132, EIGHT, 2);
    expect(slot).toBeDefined();
    const count = Math.round((676 - 8 + 1) / ((slot as number) + 1));
    expect(count).toBeGreaterThanOrEqual(2);
    expect(count * (slot as number) + (count - 1)).toBeCloseTo(676 - 8);
  });

  it('a row or a name that came out wider than reckoned steps back: the wide row to slots, the list a step down', () => {
    expect(wideLayout(1084, 200, THREE, 3).slot).toBeUndefined();
    expect(wideLayout(1084, 200, THREE, 3, true).slot).toBeDefined();
    const big = listStep(472, 472, THREE, { w: 7, h: 7 });
    expect(rank(listStep(472, 472, THREE, { w: 7, h: 7 }, true).time)).toBeLessThan(rank(big.time));
  });

  it('a list three squares wide and up to four high keeps the small list, whatever its px size', () => {
    for (const h of [1, 2, 3, 4]) expect(listStep(400, 600, THREE, { w: 3, h })).toBe(SMALL_LIST);
    expect(listStep(0, 0, THREE, { w: 7, h: 7 })).toBe(SMALL_LIST);
  });

  it('a large list grows its rows only while they all still fit its height', () => {
    const big = listStep(472, 472, THREE, { w: 7, h: 7 });
    expect(big.time).toBe('5xl');
    expect(THREE.length * (big.rowPx + 1)).toBeLessThanOrEqual(472 - 16);
    const many = listStep(472, 472, EIGHT, { w: 7, h: 7 });
    expect(EIGHT.length * (many.rowPx + 1)).toBeLessThanOrEqual(472 - 16);
    expect(rank(many.time)).toBeLessThan(rank(big.time));
  });

  it('a grown row widens the gutter and the meridian column with it, and carries the step sizes', () => {
    const step = listStep(472, 472, THREE, { w: 7, h: 7 });
    render(
      <TimeGapRow name="London" timeZone="Europe/London" gap={{ minutes: -120, day: 0 }} now={OCT} t={tOf('en')} first last step={step} />,
    );
    expect(document.querySelector('[data-part="meridian"]')).toHaveClass(step.gutter);
    expect((row0() as HTMLElement).style.minHeight).toBe(`${step.rowPx}px`);
    expect(screen.getByText('12:20')).toHaveClass('text-5xl');
  });

  it('past the largest step a face is enlarged as a whole, in steps of at least a quarter, and only as far as it fits', () => {
    expect(zoomFor(100, 100, 124, 1000)).toBe(1);
    expect(zoomFor(100, 100, 125, 1000)).toBe(1.25);
    expect(zoomFor(100, 100, 1000, 160)).toBe(1.5);
    expect(zoomFor(100, 100, 5000, 5000)).toBe(ZOOMS.at(-1));
  });

  it('the largest wide faces (20x9, 16x7) enlarge their cities; 16x3 and anything short of the largest step keep their look', () => {
    const big = wideLayout(1356, 608, THREE, 9);
    expect(big.step.time).toBe('5xl');
    expect(big.zoom).toBe(1.75);
    expect(wideLayout(1084, 472, THREE, 7).zoom).toBe(1.5);
    expect(wideLayout(1084, 200, THREE, 3).zoom).toBe(1);
    expect(wideLayout(676, 132, THREE, 2).zoom).toBe(1);
    expect(wideLayout(676, 132, EIGHT, 2).zoom).toBe(1);
    expect(wideLayout(1356, 608, THREE, 9, true).zoom).toBe(1);
  });

  it('a large list enlarges its rows only at the largest step, and not once a name came out cut', () => {
    const step = listStep(476, 608, THREE, { w: 7, h: 9 });
    expect(listZoom(476, 608, THREE, step)).toBe(1.25);
    expect(listZoom(476, 608, THREE, step, true)).toBe(1);
    expect(listZoom(472, 472, THREE, listStep(472, 472, THREE, { w: 7, h: 7 }))).toBe(1);
    expect(listZoom(400, 600, THREE, SMALL_LIST)).toBe(1);
  });

  it('a zoomed face draws its content and gutter larger together', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 476, height: 608 } as DOMRect);
    show(9, 'en', DEFAULT_OPTIONS, { w: 7 });
    const content = document.querySelector<HTMLElement>('[data-zoom]');
    expect(content?.dataset.zoom).toBe('1.25');
    expect(content?.style.zoom).toBe('1.25');
    expect(document.querySelector<HTMLElement>('[data-part="gutter"]')?.style.zoom).toBe('1.25');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('a wide city stacks the name over the time over the gap and the date note; in a slot it takes the slot width', () => {
    const { step } = wideLayout(1084, 200, THREE, 3);
    render(
      <TimeGapCell name="Tokyo" timeZone="Asia/Tokyo" gap={{ minutes: 360, day: 1 }} now={OCT} t={tOf('en')} step={step} slot={150} />,
    );
    const cell = document.querySelector<HTMLElement>('[data-slot="time-gap-cell"]');
    expect(cell).toHaveClass('flex-col');
    expect(cell?.style.width).toBe('150px');
    expect(cell?.textContent).toBe('Tokyo20:20+6 htomorrow');
    expect(screen.getByRole('img', { name: '+6 h ahead of you' })).toBeInTheDocument();
  });
});
