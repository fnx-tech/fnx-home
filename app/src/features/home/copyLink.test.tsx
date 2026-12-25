import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CardFolder, defineCard } from '../../platform/cards/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import ar from '../../words/ar.json';
import en from '../../words/en.json';
import { HomePage } from './HomePage';

const folders: CardFolder[] = [
  {
    folder: 'probe',
    spec: defineCard({
      id: 'probe',
      nameKey: 'card.probe.name',
      sizes: [{ w: 6, h: 2 }],
      startSize: { w: 6, h: 2 },
      outside: [],
      render: () => <a href="https://example.org/page">Example page</a>,
    }),
    words: { en: { 'card.probe.name': 'Probe' }, ar: { 'card.probe.name': 'مسبار' } },
  },
];

function mount() {
  const store = createDeviceStore(createMemoryBackend());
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
}

function clipboardIs(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

async function copyLink() {
  fireEvent.contextMenu(await screen.findByRole('link', { name: 'Example page' }));
  fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: en['menu.copy-link'] }));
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
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('Copy link in the right-click menu', () => {
  it('has its failure words in English and Arabic', () => {
    expect(en['menu.link-copy-failed']).toBe('The link could not be copied.');
    expect(ar['menu.link-copy-failed']).toBe('تعذّر نسخ الرابط.');
  });

  it('says so in a toast when the clipboard refuses', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    clipboardIs({ writeText });
    mount();
    await copyLink();
    expect(await screen.findByText(en['menu.link-copy-failed'])).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('https://example.org/page');
    expect(screen.queryByText(en['menu.link-copied'])).toBeNull();
  });

  it('says so in a toast when the browser has no clipboard', async () => {
    clipboardIs(undefined);
    mount();
    await copyLink();
    expect(await screen.findByText(en['menu.link-copy-failed'])).toBeInTheDocument();
  });

  it('says the link was copied when it was', async () => {
    clipboardIs({ writeText: vi.fn().mockResolvedValue(undefined) });
    mount();
    await copyLink();
    await waitFor(() => expect(screen.getByText(en['menu.link-copied'])).toBeInTheDocument());
  });
});
