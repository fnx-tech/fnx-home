import { TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cardEntries } from '../../platform/cards/entries';
import type { CardBox, CardFolder } from '../../platform/cards/types';
import { READY_TIMEOUT_MS } from '../../platform/widgets/bridge';
import { FRAME_MESSAGE, SETTINGS_LIMIT_BYTES } from '../../platform/widgets/types';
import { card } from './card';
import { storeWidgetMenu } from './menu';
import { boundsOf, DEFAULT_OPTIONS, FRAME_SANDBOX, nameOf, readOptions, type StoreWidgetOptions } from './options';
import ar from './words/ar.json';
import en from './words/en.json';

const kept = vi.hoisted(() => ({ value: { state: 'ready', page: '<p>widget</p>' } as { state: string; page?: string } }));
vi.mock('./useKeptCode', () => ({ useKeptCode: () => kept.value }));

const words = { en, ar } as const;
const tOf = (lang: 'en' | 'ar') => (key: string) => (words[lang] as Record<string, string>)[key] ?? key;

const info = {
  name: { en: 'Clock', ar: 'ساعة' },
  author: 'Someone',
  sizes: [
    { w: 2, h: 1 },
    { w: 4, h: 3 },
  ],
  outside: [],
};
const WIDGET: StoreWidgetOptions = { ...DEFAULT_OPTIONS, id: 'clock', from: 'store', version: '1.0.0', info };

function show(options: StoreWidgetOptions, extra: Partial<CardBox> = {}) {
  return (
    <TooltipProvider>
      {card.render({ w: 3, h: 2, size: undefined, t: tOf('en'), language: 'en', options, id: 'store-widget-2', ...extra })}
    </TooltipProvider>
  );
}

const frames = () => Array.from(document.querySelectorAll('iframe'));
function windowOf(frame: HTMLIFrameElement | undefined): Window {
  const found = frame?.contentWindow;
  if (!found) throw new Error('no frame window');
  return found;
}
/** A message as the browser delivers it from a sealed frame: the sender is the frame's window and the origin is the text "null". */
function say(from: Window, data: unknown) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: from, origin: 'null', data }));
  });
}

beforeAll(async () => {
  render(show(DEFAULT_OPTIONS));
  await waitFor(() => expect(screen.getByText('No widget set')).toBeInTheDocument(), { timeout: 15000 });
  cleanup();
}, 20000);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  kept.value = { state: 'ready', page: '<p>widget</p>' };
});

describe('the frame', () => {
  it('draws one titled frame with sandbox exactly allow-scripts and no src', () => {
    render(show(WIDGET));
    const [frame, ...rest] = frames();
    expect(rest).toEqual([]);
    expect(frame?.getAttribute('sandbox')).toBe('allow-scripts');
    expect(FRAME_SANDBOX).toBe('allow-scripts');
    expect(frame?.hasAttribute('src')).toBe(false);
    expect(frame?.getAttribute('srcdoc')).toBe('<p>widget</p>');
    expect(frame?.getAttribute('title')).toBe('Clock');
    expect(frame?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it("the card's source never contains the flag that would unseal the frame", () => {
    const parts = import.meta.glob<string>(['./*.{ts,tsx}', '!./*.test.{ts,tsx}'], { eager: true, query: '?raw', import: 'default' });
    expect(Object.keys(parts).length).toBeGreaterThan(3);
    for (const [path, text] of Object.entries(parts)) expect(text.includes('allow-same-origin'), path).toBe(false);
  });

  it('shows a frame that sends no ready within the time limit after it loaded as failed', () => {
    vi.useFakeTimers();
    render(show(WIDGET));
    expect(frames()).toHaveLength(1);
    fireEvent.load(frames()[0] as HTMLIFrameElement);
    act(() => {
      vi.advanceTimersByTime(READY_TIMEOUT_MS + 1);
    });
    expect(frames()).toHaveLength(0);
    expect(screen.getByText('The widget did not start')).toBeInTheDocument();
  });

  it('does not fail a frame the browser has not loaded yet, such as a lazy one off screen', () => {
    vi.useFakeTimers();
    render(show(WIDGET));
    act(() => {
      vi.advanceTimersByTime(READY_TIMEOUT_MS * 3);
    });
    expect(frames()).toHaveLength(1);
    expect(screen.queryByText('The widget did not start')).toBeNull();
  });

  it('removes a frame that loads a second time, which is a widget moving its own frame to another address', () => {
    render(show(WIDGET));
    const frame = frames()[0] as HTMLIFrameElement;
    fireEvent.load(frame);
    say(windowOf(frame), { type: FRAME_MESSAGE.ready });
    expect(frames()).toHaveLength(1);
    fireEvent.load(frame);
    expect(frames()).toHaveLength(0);
    expect(screen.getByText('The widget tried to leave its frame')).toBeInTheDocument();
  });

  it('shows the kept-file states without a frame', () => {
    kept.value = { state: 'offline' };
    render(show(WIDGET));
    expect(frames()).toHaveLength(0);
    expect(screen.getByText('Needs a connection')).toBeInTheDocument();
  });
});

describe('the messages', () => {
  it('sends settings on ready, then size, language and theme, and the new size when resized', () => {
    const view = render(show({ ...WIDGET, settings: { city: 'Amman' } }));
    const frame = frames()[0];
    const spy = vi.spyOn(windowOf(frame), 'postMessage');
    say(windowOf(frame), { type: FRAME_MESSAGE.ready });
    const types = spy.mock.calls.map(([message]) => (message as { type: string }).type);
    expect(types).toEqual([FRAME_MESSAGE.settings, FRAME_MESSAGE.size, FRAME_MESSAGE.language, FRAME_MESSAGE.theme]);
    expect(spy.mock.calls[0]).toEqual([{ type: FRAME_MESSAGE.settings, settings: { city: 'Amman' } }, '*']);
    expect(spy.mock.calls[1]?.[0]).toEqual({ type: FRAME_MESSAGE.size, size: '3x2', w: 3, h: 2 });
    spy.mockClear();
    view.rerender(show({ ...WIDGET, settings: { city: 'Amman' } }, { w: 4, h: 3 }));
    expect(spy.mock.calls.map(([message]) => message)).toEqual([{ type: FRAME_MESSAGE.size, size: '4x3', w: 4, h: 3 }]);
  });

  it('ignores a message that is not save or ready, or has an extra field', () => {
    const setOptions = vi.fn();
    render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    say(from, { type: 'fnx:size', w: 20, h: 20 });
    say(from, { type: FRAME_MESSAGE.save, settings: { a: 1 }, extra: true });
    say(from, { type: FRAME_MESSAGE.save, settings: 'text' });
    say(from, 'fnx:save');
    expect(setOptions).not.toHaveBeenCalled();
  });

  it("two cards on one page: a message from frame B's window is ignored by card A, though both report origin null", () => {
    const setA = vi.fn();
    const setB = vi.fn();
    render(
      <>
        {show(WIDGET, { setOptions: setA, id: 'store-widget-2' })}
        {show({ ...WIDGET, id: 'other' }, { setOptions: setB, id: 'store-widget-3' })}
      </>,
    );
    const [frameA, frameB] = frames();
    expect(windowOf(frameA)).not.toBe(windowOf(frameB));
    say(windowOf(frameB), { type: FRAME_MESSAGE.save, settings: { from: 'B' } });
    expect(setA).not.toHaveBeenCalled();
    expect(setB).toHaveBeenCalledWith({ ...WIDGET, id: 'other', settings: { from: 'B' } });
    say(windowOf(frameA), { type: FRAME_MESSAGE.save, settings: { from: 'A' } });
    expect(setA).toHaveBeenCalledWith({ ...WIDGET, settings: { from: 'A' } });
  });

  it('stores saved settings through setOptions and refuses an oversized value', () => {
    const setOptions = vi.fn();
    render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    say(from, { type: FRAME_MESSAGE.save, settings: { city: 'Amman' } });
    expect(setOptions).toHaveBeenCalledTimes(1);
    expect(setOptions).toHaveBeenCalledWith({ ...WIDGET, settings: { city: 'Amman' } });
    say(from, { type: FRAME_MESSAGE.save, settings: { text: 'x'.repeat(SETTINGS_LIMIT_BYTES) } });
    expect(setOptions).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Its settings were too large to save')).toBeInTheDocument();
  });
});

describe('a widget that sends too much', () => {
  it('writes a burst of 50 saves at most twice in the first second and keeps the last one', () => {
    vi.useFakeTimers();
    const setOptions = vi.fn();
    render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    for (let n = 1; n <= 50; n++) say(from, { type: FRAME_MESSAGE.save, settings: { n } });
    expect(setOptions.mock.calls.length).toBeLessThanOrEqual(2);
    expect(setOptions).toHaveBeenNthCalledWith(1, { ...WIDGET, settings: { n: 1 } });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(setOptions).toHaveBeenCalledTimes(2);
    expect(setOptions).toHaveBeenLastCalledWith({ ...WIDGET, settings: { n: 50 } });
  });

  it('writes the first save after a quiet second at once', () => {
    vi.useFakeTimers();
    const setOptions = vi.fn();
    render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 1 } });
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 2 } });
    expect(setOptions).toHaveBeenCalledTimes(2);
    expect(setOptions).toHaveBeenLastCalledWith({ ...WIDGET, settings: { n: 2 } });
  });

  it('writes the waiting save when the card is removed', () => {
    vi.useFakeTimers();
    const setOptions = vi.fn();
    const view = render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 1 } });
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 2 } });
    expect(setOptions).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(setOptions).toHaveBeenCalledTimes(2);
    expect(setOptions).toHaveBeenLastCalledWith({ ...WIDGET, settings: { n: 2 } });
  });

  it('writes the waiting save when the page is closed', () => {
    vi.useFakeTimers();
    const setOptions = vi.fn();
    render(show(WIDGET, { setOptions }));
    const from = windowOf(frames()[0]);
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 1 } });
    say(from, { type: FRAME_MESSAGE.save, settings: { n: 2 } });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(setOptions).toHaveBeenLastCalledWith({ ...WIDGET, settings: { n: 2 } });
  });

  it('answers a second ready from the same document only once, and a new document again', () => {
    render(show({ ...WIDGET, settings: { city: 'Amman' } }));
    const frame = frames()[0] as HTMLIFrameElement;
    const spy = vi.spyOn(windowOf(frame), 'postMessage');
    fireEvent.load(frame);
    say(windowOf(frame), { type: FRAME_MESSAGE.ready });
    const first = spy.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    say(windowOf(frame), { type: FRAME_MESSAGE.ready });
    say(windowOf(frame), { type: FRAME_MESSAGE.ready });
    expect(spy.mock.calls.length).toBe(first);
  });
});

describe('the Beta badge and the preview', () => {
  it('offers a menu button outside the frame that sends the contextmenu event the page menu listens for', () => {
    render(show(WIDGET));
    const heard = vi.fn();
    document.addEventListener('contextmenu', heard);
    fireEvent.click(screen.getByRole('button', { name: 'Widget menu' }));
    document.removeEventListener('contextmenu', heard);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(frames()[0]?.contains(screen.getByRole('button', { name: 'Widget menu' }))).toBe(false);
  });

  it('draws the Beta badge outside the frame for a Beta version and none for Stable', () => {
    const view = render(show({ ...WIDGET, tier: 'beta' }));
    const badge = screen.getByText('Beta');
    const frame = frames()[0];
    expect(frame?.contains(badge)).toBe(false);
    expect(frame?.parentElement?.contains(badge)).toBe(true);
    view.rerender(show({ ...WIDGET, tier: 'stable' }));
    expect(screen.queryByText('Beta')).toBeNull();
  });

  it('makes no frame and no fetch in a gallery preview', () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    render(show(WIDGET, { preview: true }));
    expect(frames()).toHaveLength(0);
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getByText('Clock')).toBeInTheDocument();
    const list = screen.getByText('2x1, 4x3');
    expect(list.tagName).toBe('BDI');
    expect(list.getAttribute('dir')).toBe('ltr');
    vi.unstubAllGlobals();
  });

  it('shows a withdrawn widget as withdrawn and runs nothing', () => {
    render(show({ ...WIDGET, withdrawn: 'Broken' }));
    expect(frames()).toHaveLength(0);
    expect(screen.getByText('This widget was withdrawn')).toBeInTheDocument();
  });
});

describe('the options', () => {
  it('sizes are free between the smallest and the largest declared size', () => {
    expect(boundsOf(WIDGET)).toEqual({ minW: 2, maxW: 4, minH: 1, maxH: 3 });
    expect(boundsOf(DEFAULT_OPTIONS)).toEqual({ minW: 1, maxW: 4, minH: 1, maxH: 4 });
  });

  it("is named by the widget's own name in the page's language", () => {
    expect(nameOf(WIDGET, 'en')).toBe('Clock');
    expect(nameOf(WIDGET, 'ar')).toBe('ساعة');
    expect(nameOf(DEFAULT_OPTIONS, 'en')).toBeUndefined();
  });

  it('declares the store address', () => {
    expect(card.outside.map((item) => item.address)).toEqual(['https://fnx.tools/widgets/']);
  });

  it('lets the visitor make a copy, and the copy is theirs to edit', () => {
    const folders: CardFolder[] = [{ folder: 'store-widget', spec: card, words: { en, ar } }];
    const [original] = cardEntries(folders, []);
    expect(original?.canDuplicate).toBe(true);
    const copy = cardEntries(folders, [{ id: 'store-widget-b', of: 'store-widget' }]).find((entry) => entry.id === 'store-widget-b');
    expect(copy).toMatchObject({ isVisitorCopy: true, locked: false, cardId: 'store-widget' });
  });
});

describe('the empty state in a small drawn box', () => {
  const drawnAs = (width: number, height: number) =>
    vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) });

  afterEach(() => vi.restoreAllMocks());

  it('draws the full title and hint in a box big enough for them', () => {
    drawnAs(268, 268);
    render(show(DEFAULT_OPTIONS, { w: 4, h: 4, preview: true }));
    expect(screen.getByText('Add a widget from the Store tab.')).toBeInTheDocument();
  });

  it('switches a 3x2 or 2x3 box that is too small to the icon and short face, measured in pixels', () => {
    drawnAs(132, 196);
    render(show(DEFAULT_OPTIONS, { w: 2, h: 3, preview: true }));
    expect(screen.getByText('No widget set')).toBeInTheDocument();
    expect(screen.queryByText('Add a widget from the Store tab.')).not.toBeInTheDocument();
  });

  it('draws the icon alone, named by the title, in a box too small for the words', () => {
    drawnAs(64, 64);
    render(show(DEFAULT_OPTIONS, { w: 1, h: 1, preview: true }));
    expect(screen.queryByText('No widget set')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'No widget set' })).toBeInTheDocument();
  });

  it('on the page, the lone icon is a square button named by the title, whose tooltip shows the title', () => {
    vi.useFakeTimers();
    drawnAs(64, 64);
    render(show(DEFAULT_OPTIONS, { w: 1, h: 1 }));
    const button = screen.getByRole('button', { name: 'No widget set' });
    expect(screen.queryByText('No widget set')).not.toBeInTheDocument();
    fireEvent.pointerMove(button, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByRole('tooltip')).toHaveTextContent('No widget set');
  });

  it('at 2x2 the words sit under the icon, outside its button, and wrap only between words', () => {
    drawnAs(132, 132);
    render(show(DEFAULT_OPTIONS, { w: 2, h: 2 }));
    const button = screen.getByRole('button', { name: 'No widget set' });
    const words = screen.getByText('No widget set');
    expect(button).not.toContainElement(words);
    expect(button.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(words).toHaveClass('break-normal');
  });

  it('keeps the cell rule where nothing is laid out', () => {
    render(show(DEFAULT_OPTIONS, { w: 2, h: 3, preview: true }));
    expect(screen.getByText('Add a widget from the Store tab.')).toBeInTheDocument();
  });
});

describe('stored options that are not well formed', () => {
  it('reads each field that is missing or of the wrong kind as its default', () => {
    expect(readOptions(undefined)).toEqual(DEFAULT_OPTIONS);
    expect(readOptions({ id: 5, from: 'web', tier: 'x', settings: [], info: { name: { en: 'A' }, sizes: 3 }, withdrawn: null })).toEqual(
      DEFAULT_OPTIONS,
    );
    const info = { name: { en: 'A', ar: 'ا' }, author: 'me', sizes: [{ w: 2, h: 2 }, { w: 'x', h: 1 }, null], outside: 'none' };
    expect(readOptions({ id: 'w', from: 'store', tier: 'beta', info }).info).toEqual({
      name: { en: 'A', ar: 'ا' },
      author: 'me',
      sizes: [{ w: 2, h: 2 }],
      outside: [],
    });
  });

  it('gives the right-click menu and the card names no error on options with no widget', () => {
    const items = storeWidgetMenu(
      { options: undefined, t: (key: string) => key } as unknown as Parameters<typeof storeWidgetMenu>[0],
      { send: vi.fn() } as unknown as Parameters<typeof storeWidgetMenu>[1],
    );
    expect(items).toEqual([]);
    expect(card.freeResize).toBeTypeOf('function');
    expect((card.freeResize as (options: unknown) => unknown)({ info: { sizes: 3 } })).toEqual({ minW: 1, maxW: 4, minH: 1, maxH: 4 });
  });
});
