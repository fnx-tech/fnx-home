import { DeviceCapabilitiesProvider, Toaster } from '@fenix/ui';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { CardOptionsSheet, type CardOptionsWordKey } from './CardOptionsSheet';
import { COPIES_KEY, ISSUED_KEY, nextCopyId, optionsKey, surfaceKey } from './entries';
import { card as stripCard } from './fixtures/strip/card';
import stripAr from './fixtures/strip/words/ar.json';
import stripEn from './fixtures/strip/words/en.json';
import { toGridCards } from './registry';
import type { CardFolder } from './types';
import { useCardSettings } from './useCardSettings';

const strip: CardFolder = { folder: 'strip', spec: stripCard, words: { en: stripEn, ar: stripAr } };
const folders = [strip];
const memoryStore = () => createDeviceStore(createMemoryBackend());
const box = { w: 4, h: 1, size: undefined };
const text = (node: ReactNode) => render(<div>{node}</div>).container.textContent;

describe('the card list with copies', () => {
  afterEach(cleanup);

  it('shows a card with built-in copies only as its copies, free-size and in the page language', () => {
    const [ai, study, ...rest] = toGridCards(folders, 'en');
    expect(rest).toEqual([]);
    expect([ai?.id, ai?.label, study?.id, study?.label]).toEqual(['strip-ai', 'AI', 'strip-study', 'Study']);
    expect(ai).toMatchObject({ sizes: [], freeResize: { minW: 2, maxW: 12, minH: 1, maxH: 4 } });
    expect(toGridCards(folders, 'ar').map((card) => card.label)).toEqual(['الذكاء الاصطناعي', 'الدراسة']);
  });

  it('gives each copy its own id and options in the render box', () => {
    const [ai, study] = toGridCards(folders, 'en');
    expect(text(ai?.render(box))).toBe('strip-ai AI 4x1 undefined');
    cleanup();
    expect(text(study?.render(box))).toBe('strip-study Study 4x1 undefined');
  });

  it('adds the visitor copies, with their stored options, after the card', () => {
    const data = {
      copies: [{ id: 'strip-2', of: 'strip' }],
      storedOptions: (id: string) => (id === 'strip-2' ? { name: 'Mine', showName: true } : { name: 'Hacked', showName: false }),
      surfaceOf: () => 'default',
    };
    const cards = toGridCards(folders, 'en', data);
    expect(cards.map((card) => [card.id, card.label])).toEqual([
      ['strip-ai', 'AI'],
      ['strip-study', 'Study'],
      ['strip-2', 'Strip 2'],
    ]);
    expect(text(cards[2]?.render(box))).toBe('strip-2 Mine 4x1 undefined');
    cleanup();
    expect(text(cards[0]?.render(box))).toBe('strip-ai AI 4x1 undefined');
  });

  it('leaves out a copy of a card that does not exist', () => {
    const data = { copies: [{ id: 'sample-2', of: 'sample' }], storedOptions: () => undefined, surfaceOf: () => 'default' };
    expect(toGridCards(folders, 'en', data)).toHaveLength(2);
  });
});

describe('useCardSettings', () => {
  afterEach(cleanup);

  it('duplicates a locked copy into an editable one with the same options and surface', () => {
    const store = memoryStore();
    store.write(surfaceKey('strip-ai'), 'transparent', 1);
    const { result } = renderHook(() => useCardSettings(folders, store));
    let id: string | undefined;
    act(() => {
      id = result.current.duplicate('strip-ai');
    });
    expect(id).toBe('strip-2');
    expect(result.current.copies).toEqual([{ id: 'strip-2', of: 'strip' }]);
    expect(store.read(optionsKey('strip-2'), { version: 1 })).toEqual({ name: 'AI', showName: true });
    expect(result.current.surfaceOf('strip-2')).toBe('transparent');
    act(() => {
      id = result.current.duplicate('strip-2');
    });
    expect(id).toBe('strip-3');
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['strip-ai', 'strip-study', 'strip-2', 'strip-3']);
  });

  it('never makes the id of a deleted copy again', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings(folders, store));
    let first: string | undefined;
    let second: string | undefined;
    act(() => {
      first = result.current.duplicate('strip-ai');
    });
    act(() => result.current.deleteCopy(first as string));
    act(() => {
      second = result.current.addCopy('strip');
    });
    expect([first, second]).toEqual(['strip-2', 'strip-3']);
    expect(result.current.entries.find((entry) => entry.id === 'strip-3')?.label).toBe('Strip 3');
  });

  it('gives two tabs on one device different ids and keeps both copies', () => {
    const store = memoryStore();
    const tabA = renderHook(() => useCardSettings(folders, store));
    const tabB = renderHook(() => useCardSettings(folders, store));
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = tabA.result.current.addCopy('strip');
    });
    act(() => {
      b = tabB.result.current.addCopy('strip');
    });
    expect(a).not.toBe(b);
    expect(store.read<{ id: string }[]>(COPIES_KEY, { version: 1 })?.map((copy) => copy.id)).toEqual([a, b]);
  });

  it('keeps the ids already stored valid, and continues after the highest of them', () => {
    const store = memoryStore();
    store.write(COPIES_KEY, [{ id: 'strip-5', of: 'strip' }], 1);
    const { result } = renderHook(() => useCardSettings(folders, store));
    expect(result.current.entries.find((entry) => entry.id === 'strip-5')?.label).toBe('Strip 5');
    let made: string | undefined;
    act(() => {
      made = result.current.addCopy('strip');
    });
    expect(made).toBe('strip-6');
    expect(nextCopyId('strip', new Set(['strip', 'strip-ai', 'strip-2']), 7)).toBe('strip-8');
  });

  it('lets a locked copy change only its open keys, and an editable copy change everything', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings(folders, store));
    act(() => result.current.setOptions('strip-study', { name: 'Hacked', showName: true }));
    const [, study] = toGridCards(folders, 'en', result.current);
    expect(text(study?.render(box))).toBe('strip-study Study 4x1 undefined');
    expect(result.current.storedOptions('strip-study')).toEqual({ name: 'Study', showName: true });
    act(() => {
      result.current.duplicate('strip-study');
    });
    act(() => result.current.setOptions('strip-2', { name: 'Mine', showName: false }));
    expect(result.current.storedOptions('strip-2')).toEqual({ name: 'Mine', showName: false });
  });

  it('deletes a visitor copy with its data, and never a built-in copy', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings(folders, store));
    act(() => {
      result.current.duplicate('strip-ai');
    });
    act(() => result.current.setSurface('strip-2', 'rgb(var(--palette-blue))'));
    act(() => result.current.deleteCopy('strip-ai'));
    expect(result.current.entries.map((entry) => entry.id)).toContain('strip-ai');
    act(() => result.current.hide('strip-2'));
    act(() => result.current.deleteCopy('strip-2'));
    expect(result.current.entries.map((entry) => entry.id)).toEqual(['strip-ai', 'strip-study']);
    expect(store.read(optionsKey('strip-2'), { version: 1 })).toBeUndefined();
    expect(store.read(surfaceKey('strip-2'), { version: 2 })).toBeUndefined();
    expect(store.read(COPIES_KEY, { version: 1 })).toEqual([]);
    expect(result.current.hidden).toEqual([]);
  });

  it('never makes the id of a deleted copy again, also when a restore brought the copy to a lower counter', () => {
    const store = memoryStore();
    store.write(ISSUED_KEY, { strip: 2 }, 1);
    store.write(COPIES_KEY, [{ id: 'strip-3', of: 'strip' }], 1);
    const { result } = renderHook(() => useCardSettings(folders, store));
    act(() => result.current.deleteCopy('strip-3'));
    let made: string | undefined;
    act(() => {
      made = result.current.addCopy('strip');
    });
    expect(made).toBe('strip-4');
  });

  it('raises the counter when a list with a higher number is stored while the page is open', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings(folders, store));
    act(() => store.write(COPIES_KEY, [{ id: 'strip-7', of: 'strip' }], 1));
    act(() => store.write(COPIES_KEY, [], 1));
    let made: string | undefined;
    act(() => {
      made = result.current.addCopy('strip');
    });
    expect(made).toBe('strip-8');
  });

  it('hides and shows without deleting, and a reload keeps it hidden', () => {
    const store = memoryStore();
    const first = renderHook(() => useCardSettings(folders, store));
    act(() => first.result.current.setOptions('strip-study', { name: 'Study', showName: true }));
    act(() => first.result.current.hide('strip-study'));
    act(() => {
      first.result.current.duplicate('strip-ai');
    });
    act(() => first.result.current.hide('strip-2'));
    expect(first.result.current.hidden).toEqual(['strip-study', 'strip-2']);
    expect(first.result.current.entries.map((entry) => [entry.id, entry.onPage])).toEqual([
      ['strip-ai', true],
      ['strip-study', false],
      ['strip-2', false],
    ]);
    expect(toGridCards(folders, 'en', first.result.current).map((card) => card.id)).toEqual(['strip-ai']);
    first.unmount();
    const second = renderHook(() => useCardSettings(folders, store));
    expect(second.result.current.hidden).toEqual(['strip-study', 'strip-2']);
    act(() => second.result.current.show('strip-study'));
    act(() => second.result.current.show('strip-2'));
    expect(toGridCards(folders, 'en', second.result.current).map((card) => card.id)).toEqual(['strip-ai', 'strip-study', 'strip-2']);
    expect(second.result.current.storedOptions('strip-study')).toEqual({ name: 'Study', showName: true });
    expect(second.result.current.copies).toEqual([{ id: 'strip-2', of: 'strip' }]);
  });

  it('adds copies with default options, several times, and tells which cards can be added', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings(folders, store));
    let ids: (string | undefined)[] = [];
    act(() => {
      ids = [result.current.addCopy('strip')];
    });
    act(() => {
      ids.push(result.current.addCopy('strip'));
    });
    expect(ids).toEqual(['strip-2', 'strip-3']);
    expect(result.current.entries.filter((entry) => entry.isVisitorCopy).map((entry) => entry.onPage)).toEqual([true, true]);
    expect(store.read(optionsKey('strip-2'), { version: 1 })).toEqual({ name: '', showName: true });
    expect(result.current.addCopy('nothing')).toBeUndefined();
    expect(result.current.canAdd('strip')).toBe(true);
    expect(result.current.canAdd('nothing')).toBe(false);
  });

  it('allows a single-instance card only while it is off the page', () => {
    const single: CardFolder = { folder: 'sample', spec: { ...stripCard, id: 'sample', copies: undefined }, words: strip.words };
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings([single], store));
    expect(result.current.canAdd('sample')).toBe(false);
    act(() => result.current.hide('sample'));
    expect(result.current.canAdd('sample')).toBe(true);
    expect(result.current.addCopy('sample')).toBeUndefined();
    act(() => result.current.show('sample'));
    expect(result.current.canAdd('sample')).toBe(false);
  });

  it('follows a change made in another tab and drops a surface set back to default', () => {
    const backend = createMemoryBackend();
    const store = createDeviceStore(backend);
    const { result } = renderHook(() => useCardSettings(folders, store));
    act(() => backend.changeExternally(surfaceKey('strip-ai'), JSON.stringify({ v: 2, t: 1, d: 'transparent' })));
    expect(result.current.surfaceOf('strip-ai')).toBe('transparent');
    act(() => result.current.setSurface('strip-ai', 'default'));
    expect(result.current.surfaceOf('strip-ai')).toBe('default');
  });
});

const WORDS: Record<CardOptionsWordKey, string> = {
  'card-options.title': 'Card options',
  'card-options.close': 'Close',
  'card-options.surface': 'Surface',
  'card-options.surface.default': 'Default',
  'card-options.surface.solid': 'Solid',
  'card-options.surface.transparent': 'Transparent',
  'card-options.surface.colour': 'Colour',
  'card-options.colour': 'Card colour',
  'card-options.card': 'Card settings',
  'card-options.locked': 'Built in',
  'card-options.duplicate': 'Duplicate',
  'card-options.remove': 'Remove',
  'card-options.saved': 'Saved',
};

function Sheet({
  id,
  store,
  onClose,
  language = 'en',
}: {
  id: string | undefined;
  store: ReturnType<typeof memoryStore>;
  onClose: () => void;
  language?: 'en' | 'ar';
}) {
  const settings = useCardSettings(folders, store);
  return (
    <DeviceCapabilitiesProvider>
      <CardOptionsSheet id={id} onClose={onClose} settings={settings} language={language} t={(key) => WORDS[key]} />
    </DeviceCapabilitiesProvider>
  );
}

describe('CardOptionsSheet', () => {
  afterEach(cleanup);

  it('stays closed with no card', () => {
    render(<Sheet id={undefined} store={memoryStore()} onClose={() => {}} />);
    expect(screen.queryByText('Card options')).not.toBeInTheDocument();
  });

  it('shows a locked copy with its name, surface choice, locked part, Duplicate and Remove', () => {
    render(<Sheet id="strip-ai" store={memoryStore()} onClose={() => {}} />);
    expect(screen.getByText('AI')).toBeInTheDocument();
    expect(screen.getByText('Card options')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Transparent' })).toBeInTheDocument();
    expect(screen.getByText('Built in')).toBeInTheDocument();
    expect(screen.getByText('name AI shown true locked true open showName')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('keeps the surface choice, and shows the colour swatches only after Colour is picked', () => {
    const store = memoryStore();
    render(<Sheet id="strip-ai" store={store} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Transparent' }));
    expect(store.read(surfaceKey('strip-ai'), { version: 2 })).toBe('transparent');
    expect(screen.queryByRole('radiogroup', { name: 'Card colour' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Colour' }));
    const group = screen.getByRole('radiogroup', { name: 'Card colour' });
    const [firstSwatch] = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'));
    if (!firstSwatch) throw new Error('no swatch');
    fireEvent.click(firstSwatch);
    expect(store.read<string>(surfaceKey('strip-ai'), { version: 2 })).toMatch(/\(/);
    fireEvent.click(screen.getByRole('radio', { name: 'Default' }));
    expect(store.read(surfaceKey('strip-ai'), { version: 2 })).toBeUndefined();
  });

  it('applies the first swatch at once when Colour is picked with none stored', () => {
    const store = memoryStore();
    render(<Sheet id="strip-ai" store={store} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Colour' }));
    expect(store.read<string>(surfaceKey('strip-ai'), { version: 2 })).toMatch(/\(/);
  });

  it('says Saved once, after the changes pause', () => {
    vi.useFakeTimers();
    try {
      render(
        <>
          <Toaster />
          <Sheet id="strip-ai" store={memoryStore()} onClose={() => {}} />
        </>,
      );
      fireEvent.click(screen.getByRole('radio', { name: 'Transparent' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Solid' }));
      expect(screen.queryByText('Saved')).not.toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getAllByText('Saved')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a locked copy change its open key and nothing else', () => {
    const store = memoryStore();
    render(<Sheet id="strip-study" store={store} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /^name Study shown false/ }));
    expect(store.read(optionsKey('strip-study'), { version: 1 })).toEqual({ name: 'Study', showName: true });
  });

  it('duplicates, then closes; Remove hides any card, keeps its data and reports it', () => {
    const store = memoryStore();
    const onClose = vi.fn();
    const onRemoved = vi.fn();
    function Removable({ id }: { id: string }) {
      const settings = useCardSettings(folders, store);
      return (
        <DeviceCapabilitiesProvider>
          <CardOptionsSheet id={id} onClose={onClose} onRemoved={onRemoved} settings={settings} language="en" t={(key) => WORDS[key]} />
        </DeviceCapabilitiesProvider>
      );
    }
    const { rerender } = render(<Removable id="strip-ai" />);
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(store.read(COPIES_KEY, { version: 1 })).toEqual([{ id: 'strip-2', of: 'strip' }]);
    rerender(<Removable id="strip-2" />);
    expect(screen.getByText('Strip 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onRemoved).toHaveBeenCalledWith('strip-2');
    expect(store.read(COPIES_KEY, { version: 1 })).toEqual([{ id: 'strip-2', of: 'strip' }]);
    expect(store.read('grid.hidden', { version: 1 })).toEqual(['strip-2']);
    rerender(<Removable id="strip-ai" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(store.read('grid.hidden', { version: 1 })).toEqual(['strip-2', 'strip-ai']);
  });
});

describe('cards that start hidden', () => {
  const later: CardFolder = { folder: 'strip', spec: { ...stripCard, defaultHidden: true }, words: { en: stripEn, ar: stripAr } };

  it('is off the page for a fresh store, can be added, and a stored list decides after that', () => {
    const store = memoryStore();
    const { result } = renderHook(() => useCardSettings([later], store));
    expect(result.current.hidden).toEqual(['strip-ai', 'strip-study']);
    expect(result.current.entries.every((entry) => !entry.onPage)).toBe(true);
    act(() => result.current.show('strip-ai'));
    expect(store.read('grid.hidden', { version: 1 })).toEqual(['strip-study']);
    expect(result.current.hidden).toEqual(['strip-study']);
  });

  it('keeps the other defaults when the visitor hides something else, and leaves a stored list alone', () => {
    const store = memoryStore();
    store.write('grid.hidden', [], 1);
    const { result } = renderHook(() => useCardSettings([later], store));
    expect(result.current.hidden).toEqual([]);
  });
});

describe('CardOptionsSheet direction', () => {
  afterEach(cleanup);

  it('is right-to-left in Arabic and left-to-right in English', () => {
    const { unmount } = render(<Sheet id="strip-ai" store={memoryStore()} onClose={() => {}} language="ar" />);
    expect(screen.getByRole('dialog').getAttribute('dir')).toBe('rtl');
    unmount();
    render(<Sheet id="strip-ai" store={memoryStore()} onClose={() => {}} language="en" />);
    expect(screen.getByRole('dialog').getAttribute('dir')).toBe('ltr');
  });
});
