import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CardFolder, defineCard } from '../../platform/cards/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { HomePage } from './HomePage';

// A third language as a words file would be found: French, with only the frame words it needs here.
vi.mock('../../platform/language/words', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../platform/language/words')>();
  const ar = (await import('../../words/ar.json')).default;
  const catalog = original.createLanguageCatalog({
    ar: async () => ar,
    fr: async () => ({ 'language.name': 'Français', 'language.direction': 'ltr', 'settings.open': 'Réglages' }),
  });
  return { ...original, languageCatalog: catalog };
});

const folders: CardFolder[] = [
  {
    folder: 'note',
    spec: defineCard({
      id: 'note',
      nameKey: 'card.note.name',
      sizes: [{ w: 3, h: 2 }],
      startSize: { w: 3, h: 2 },
      outside: [],
      render: (box) => <div data-testid="card-note">{box.t('card.note.name')}</div>,
    }),
    // the card has no French file: its words come from English
    words: { en: { 'card.note.name': 'Note' }, ar: { 'card.note.name': 'ملاحظة' } },
  },
];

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
  document.documentElement.removeAttribute('dir');
  document.documentElement.removeAttribute('lang');
});

function page() {
  const store = createDeviceStore(createMemoryBackend());
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  return (
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <HomePage folders={folders} store={store} preferred={['fr']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>
  );
}

describe('a third language', () => {
  it('opens in the browser language, and a card with no words in it shows English', async () => {
    render(page());
    expect(await screen.findByTestId('card-note')).toHaveTextContent('Note');
    expect(document.documentElement).toHaveAttribute('lang', 'fr');
  });

  it('shows its own name in the language switcher', async () => {
    render(page());
    await screen.findByTestId('card-note');
    fireEvent.click(screen.getByRole('button', { name: /Settings|Réglages/ }));
    // with three languages the switcher shows the current one by its own name and lists all three

    const current = await screen.findByRole('button', { name: /Français/ }, { timeout: 5000 });
    fireEvent.keyDown(current, { key: 'Enter' });
    expect((await screen.findAllByRole('menuitemradio')).map((item) => item.textContent)).toEqual(['English', 'العربية', 'Français']);
  });
});
