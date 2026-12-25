import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import en from '../../words/en.json';
import { HomePage } from './HomePage';

const files = vi.hoisted(() => ({ sheetFails: false }));

vi.mock('../settings/SettingsSheet', async (importOriginal) => {
  if (files.sheetFails) throw new Error('Failed to fetch dynamically imported module');
  return importOriginal();
});

const SLOW = { timeout: 8000 };
const TEST_LIMIT = 20_000;

function page() {
  const store = createDeviceStore(createMemoryBackend());
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <HomePage folders={[]} store={store} preferred={['en']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  files.sheetFails = false;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a settings sheet file of the home that does not load', () => {
  it(
    'closes the failed sheet with Close, so the page is usable again',
    async () => {
      files.sheetFails = true;
      page();
      fireEvent.click(await screen.findByRole('button', { name: en['settings.open'] }, SLOW));
      const failed = await screen.findByRole('dialog', {}, SLOW);
      fireEvent.click(within(failed).getByRole('button', { name: en['settings.close'] }));
      expect(screen.queryByText(en['load.failed'])).toBeNull();
      expect(screen.getByRole('button', { name: en['settings.open'] })).toBeInTheDocument();
    },
    TEST_LIMIT,
  );

  it(
    'shows the message with Close and Retry when the settings sheet fails, keeps the page, and opens the sheet on Retry',
    async () => {
      files.sheetFails = true;
      page();
      fireEvent.click(await screen.findByRole('button', { name: en['settings.open'] }, SLOW));
      const failed = await screen.findByRole('dialog', {}, SLOW);
      expect(failed).toHaveTextContent(en['load.failed']);
      expect(screen.getByRole('heading', { name: en['site.name'], hidden: true })).toBeInTheDocument();

      files.sheetFails = false;
      fireEvent.click(within(failed).getByRole('button', { name: en['widget.retry'] }));
      expect(await screen.findByRole('dialog', { name: en['settings.title'] }, SLOW)).toBeInTheDocument();
      expect(screen.queryByText(en['load.failed'])).toBeNull();
    },
    TEST_LIMIT,
  );
});
