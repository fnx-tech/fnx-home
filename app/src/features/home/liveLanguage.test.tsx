import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { languageCatalog } from '../../platform/language/words';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { HomePage } from './HomePage';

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

describe('switching language without a reload', () => {
  it('changes the card words, the card names in the edit handles and the frame words together', async () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('welcome.done', true, 1);
    store.write('home.offer', { done: true }, 1);
    render(
      <FenixAppProvider brand="fenix" style="soft">
        <DeviceCapabilitiesProvider>
          <TooltipProvider>
            <HomePage store={store} preferred={['en']} />
          </TooltipProvider>
        </DeviceCapabilitiesProvider>
      </FenixAppProvider>,
    );
    expect(await screen.findByPlaceholderText(/Search our tools/)).toBeInTheDocument();
    // The cards load their code on demand, which takes seconds on a busy machine.
    expect(await screen.findByText('AI', {}, { timeout: 10_000 })).toBeInTheDocument();

    await act(async () => {
      await languageCatalog.load('ar');
      store.write('language', 'ar', 1);
    });

    await waitFor(() => expect(screen.getByPlaceholderText(/ابحث/)).toBeInTheDocument());
    expect(screen.queryByPlaceholderText(/Search our tools/)).toBeNull();
    expect(screen.getByText('الذكاء الاصطناعي')).toBeInTheDocument();
    expect(screen.queryByText('AI')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'تعديل الترتيب' }));
    const handles = await screen.findAllByRole('button', { name: /الساعة/ });
    expect(handles.length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Clock/ })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /خيارات الساعة/ })[0] as HTMLElement);
    expect(await screen.findByText('خيارات البطاقة')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'الساعة' })).toBeInTheDocument();
  }, 30_000);
});
