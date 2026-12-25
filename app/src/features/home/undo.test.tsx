import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import type { AnchorLayout } from '@fenix/ui/anchor-grid';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { card as stripCard } from '../../platform/cards/fixtures/strip/card';
import stripAr from '../../platform/cards/fixtures/strip/words/ar.json';
import stripEn from '../../platform/cards/fixtures/strip/words/en.json';
import type { CardFolder } from '../../platform/cards/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { GRID_VERSION, LAYOUT_KEY } from './defaultLayout';
import { HomePage } from './HomePage';

const folders: CardFolder[] = [{ folder: 'strip', spec: stripCard, words: { en: stripEn, ar: stripAr } }];
const hiddenIn = (store: ReturnType<typeof createDeviceStore>) => store.read<string[]>('grid.hidden', { version: 1 }) ?? [];

function mount() {
  const store = createDeviceStore(createMemoryBackend());
  // the first-visit step and the homepage offer would open over the page; these tests are about the page
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <HomePage folders={folders} store={store} preferred={['en']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
  return store;
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// The gallery loads its code on demand, which takes seconds on a busy machine.
const LAZY = { timeout: 10_000 };

describe('Undo on the page', () => {
  it('Remove then Undo puts the widget back, and the Undo of an add takes it off again', async () => {
    const store = mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click((await screen.findAllByRole('button', { name: /options/i }))[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(hiddenIn(store)).toEqual(['strip-ai']));

    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(hiddenIn(store)).toEqual([]));

    // add a copy from the gallery, then Undo hides it
    fireEvent.click(screen.getByRole('button', { name: 'Add a widget' }));
    const gallery = await screen.findByRole('dialog', {}, LAZY);
    fireEvent.click(within(gallery).getByRole('button', { name: /new strip/i }));
    const made = store.read<{ id: string }[]>('grid.copies', { version: 1 })?.[0]?.id;
    expect(made).toBeTruthy();
    const undo = await screen.findAllByRole('button', { name: 'Undo' });
    fireEvent.click(undo[undo.length - 1] as HTMLElement);
    await waitFor(() => expect(hiddenIn(store)).toEqual([made]));
  });
});

describe('The edit tools of a card', () => {
  it('carry the classes that keep the size on one line and hide its words below 11rem', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    const grid = document.querySelector('[class*="data-anchor-tool=size"]') as HTMLElement;
    expect(grid.className).toContain('[&_[data-anchor-tool=size]]:whitespace-nowrap');
    expect(grid.className).toContain('[&_[data-anchor-tool=size]_span]:[@container(max-width:11rem)]:sr-only');
  });
});

describe('Toasts and the options sheet', () => {
  it('opening a card options sheet dismisses a toast left from before, so it does not cover the sheet', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click((await screen.findAllByRole('button', { name: /options/i }))[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click((await screen.findAllByRole('button', { name: /options/i }))[0] as HTMLElement);
    await screen.findByRole('dialog', {}, LAZY);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
  });
});

describe('Toasts for added widgets', () => {
  it('two adds leave one Undo, and it takes off the latest one', async () => {
    const store = mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a widget' }));
    const gallery = await screen.findByRole('dialog', {}, LAZY);
    const add = within(gallery).getByRole('button', { name: /new strip/i });
    fireEvent.click(add);
    fireEvent.click(add);
    const copies = store.read<{ id: string }[]>('grid.copies', { version: 1 }) ?? [];
    expect(copies).toHaveLength(2);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(hiddenIn(store)).toEqual([copies[1]?.id]));
  });
});

describe('A new widget on the page', () => {
  it('a new strip from the gallery gets a home at its starting size, not its largest', async () => {
    const store = mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a widget' }));
    const gallery = await screen.findByRole('dialog', {}, LAZY);
    fireEvent.click(within(gallery).getByRole('button', { name: /new strip/i }));
    const made = store.read<{ id: string }[]>('grid.copies', { version: 1 })?.[0]?.id;
    expect(made).toBeTruthy();
    await waitFor(() => {
      const homes = store.read<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION })?.base ?? [];
      expect(homes.find((home) => home.id === made)?.size).toEqual(stripCard.startSize);
    });
  });

  it('two copies added before the page redraws both get a home and both stay on the page', async () => {
    const store = mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a widget' }));
    const gallery = await screen.findByRole('dialog', {}, LAZY);
    const add = within(gallery).getByRole('button', { name: /new strip/i });
    fireEvent.click(add);
    fireEvent.click(add);
    const copies = store.read<{ id: string }[]>('grid.copies', { version: 1 }) ?? [];
    expect(copies).toHaveLength(2);
    await waitFor(() => {
      const homes = store.read<AnchorLayout>(LAYOUT_KEY, { version: GRID_VERSION })?.base ?? [];
      for (const copy of copies) expect(homes.find((home) => home.id === copy.id)?.size).toEqual(stripCard.startSize);
    });
    expect(hiddenIn(store)).toEqual([]);
  });
});
