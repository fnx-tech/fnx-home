import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { card as sampleCard } from '../../platform/cards/fixtures/sample/card';
import sampleAr from '../../platform/cards/fixtures/sample/words/ar.json';
import sampleEn from '../../platform/cards/fixtures/sample/words/en.json';
import { card as stripCard } from '../../platform/cards/fixtures/strip/card';
import stripAr from '../../platform/cards/fixtures/strip/words/ar.json';
import stripEn from '../../platform/cards/fixtures/strip/words/en.json';
import type { CardFolder } from '../../platform/cards/types';
import { type CardSettings, useCardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { WidgetGallery } from './WidgetGallery';

const plainCopyCard = { ...sampleCard, id: 'plain', nameKey: 'card.plain.name', defaultHidden: true, copies: {} };
const folders: CardFolder[] = [
  { folder: 'sample', spec: sampleCard, words: { en: sampleEn, ar: sampleAr } },
  {
    folder: 'plain',
    spec: plainCopyCard,
    words: { en: { 'card.plain.name': 'Plain', 'card.plain.description': 'A plain card' }, ar: {} },
  },
  { folder: 'strip', spec: stripCard, words: { en: stripEn, ar: stripAr } },
];

let current: CardSettings | undefined;
const settings = () => {
  if (!current) throw new Error('not rendered');
  return current;
};

function Harness({ store, onAdded }: { store: DeviceStore; onAdded?: (id: string) => void }) {
  current = useCardSettings(folders, store, 'en');
  return (
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <WidgetGallery open onOpenChange={() => {}} settings={current} language="en" t={(key) => key} onAdded={onAdded} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>
  );
}

function setup(prepare?: (settings: CardSettings) => void) {
  const store = createDeviceStore(createMemoryBackend());
  const onAdded = vi.fn();
  render(<Harness store={store} onAdded={onAdded} />);
  if (prepare) act(() => prepare(settings()));
  return { onAdded };
}

const tile = (id: string) => screen.getByTestId(`gallery-tile-${id}`);

afterEach(() => {
  cleanup();
  current = undefined;
});

describe('WidgetGallery', () => {
  it('draws one tile per entry, removed ones included, and a new strip tile', () => {
    setup((s) => s.hide('strip-study'));
    for (const id of ['sample', 'strip-ai', 'strip-study']) expect(tile(id)).toBeTruthy();
    expect(screen.getAllByTestId(/^gallery-tile-/)).toHaveLength(settings().entries.length);
    expect(screen.getByTestId('gallery-new-strip')).toBeTruthy();
  });

  it('shows a single-instance card on the page as on the page, with no add', () => {
    setup();
    const sample = tile('sample');
    expect(within(sample).getByText('On your page')).toBeTruthy();
    expect(within(sample).queryByRole('button', { name: /add/i })).toBeNull();
    // marked by the badge only: the card is not faded
    expect(sample.getAttribute('data-dimmed')).toBeNull();
  });

  it('adds a removed single card and keeps the dialog open', () => {
    const { onAdded } = setup((s) => s.hide('sample'));
    fireEvent.click(within(tile('sample')).getByRole('button', { name: /^Add Sample/ }));
    expect(onAdded).toHaveBeenCalledWith('sample');
    expect(settings().entries.find((entry) => entry.id === 'sample')?.onPage).toBe(true);
    expect(within(tile('sample')).getByText('On your page')).toBeTruthy();
  });

  it('adds a removed strip back', () => {
    const { onAdded } = setup((s) => s.hide('strip-ai'));
    fireEvent.click(within(tile('strip-ai')).getByRole('button', { name: /^Add back/ }));
    expect(onAdded).toHaveBeenCalledWith('strip-ai');
    expect(settings().entries.find((entry) => entry.id === 'strip-ai')?.onPage).toBe(true);
  });

  it('offers Add, the description and no New strip on a hidden card that allows copies but is not a strip', () => {
    setup();
    const plain = tile('plain');
    expect(within(plain).getByRole('button', { name: /^Add Plain/ })).toBeTruthy();
    expect(within(plain).queryByRole('button', { name: /^Add back/ })).toBeNull();
    expect(within(plain).getByText('A plain card')).toBeTruthy();
    expect(screen.queryByTestId('gallery-new-plain')).toBeNull();
  });

  it('shows one check mark on a card that is on the page', () => {
    setup();
    expect(within(tile('sample')).getByText('On your page').parentElement?.querySelectorAll('svg')).toHaveLength(1);
  });

  it('clamps a long description at two lines and gives the body an opaque surface', () => {
    setup();
    expect(within(tile('plain')).getByText('A plain card').className).toContain('line-clamp-2');
    expect(screen.getByRole('tablist').parentElement?.className).toContain('bg-surface-elevated');
  });

  it('makes a new strip', () => {
    const { onAdded } = setup();
    fireEvent.click(within(screen.getByTestId('gallery-new-strip')).getByRole('button', { name: 'New strip' }));
    const made = settings().entries.find((entry) => entry.isVisitorCopy);
    expect(made?.onPage).toBe(true);
    expect(onAdded).toHaveBeenCalledWith(made?.id);
    expect(made && tile(made.id)).toBeTruthy();
  });

  it('offers delete only on visitor strips, and deletes after the confirmation', async () => {
    setup((s) => s.addCopy('strip'));
    const copy = settings().entries.find((entry) => entry.isVisitorCopy);
    if (!copy) throw new Error('no copy');
    expect(within(tile('strip-ai')).queryByRole('button', { name: /^Delete/ })).toBeNull();
    expect(within(tile('sample')).queryByRole('button', { name: /^Delete/ })).toBeNull();
    fireEvent.click(within(tile(copy.id)).getByRole('button', { name: /^Delete/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Delete this strip for good?')).toBeTruthy();
    await act(async () => fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' })));
    expect(settings().entries.some((entry) => entry.id === copy.id)).toBe(false);
    expect(screen.queryByTestId(`gallery-tile-${copy.id}`)).toBeNull();
  });

  it('keeps the strip when the confirmation is cancelled', async () => {
    setup((s) => s.addCopy('strip'));
    const copy = settings().entries.find((entry) => entry.isVisitorCopy);
    if (!copy) throw new Error('no copy');
    fireEvent.click(within(tile(copy.id)).getByRole('button', { name: /^Delete/ }));
    const confirm = await screen.findByRole('alertdialog');
    await act(async () => fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' })));
    expect(settings().entries.some((entry) => entry.id === copy.id)).toBe(true);
  });

  it('sets every card and strip in one grid, with no heading per kind', () => {
    setup();
    const tiles = [...screen.getAllByTestId(/^gallery-tile-/), screen.getByTestId('gallery-new-strip')];
    const grid = tiles[0]?.parentElement;
    expect(grid?.className).toContain('grid');
    for (const one of tiles) expect(one.parentElement).toBe(grid);
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it("names a strip's kind in small type on its tile, and does not repeat a card's own name", () => {
    setup();
    for (const id of ['strip-ai', 'strip-study']) {
      const kind = within(tile(id)).getByText('Strip');
      expect(kind.className).toContain('text-xs');
    }
    expect(within(screen.getByTestId('gallery-new-strip')).getByText('Strip')).toBeTruthy();
    expect(within(tile('sample')).getAllByText('Sample')).toHaveLength(1);
  });

  it("gives a strip's tile its card's description as the line", () => {
    setup();
    expect(within(tile('strip-ai')).getByText('card.strip.description')).toBeTruthy();
  });

  it('filters by name and shows the empty state when nothing matches', () => {
    setup();
    const search = screen.getByRole('searchbox', { name: 'Search widgets' });
    fireEvent.change(search, { target: { value: 'study' } });
    expect(screen.queryByTestId('gallery-tile-sample')).toBeNull();
    expect(tile('strip-study')).toBeTruthy();
    expect(screen.queryByTestId('gallery-tile-strip-ai')).toBeNull();
    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByText('No widget matches your search')).toBeTruthy();
  });
});
