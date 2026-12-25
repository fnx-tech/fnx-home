import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import en from '../../words/en.json';
import { HomePage } from './HomePage';

const files = vi.hoisted(() => ({ backupFails: false }));

vi.mock('../backup/BackupSettings', async (importOriginal) => {
  if (files.backupFails) throw new Error('Failed to fetch dynamically imported module');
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
  files.backupFails = false;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a section file of the settings that does not load', () => {
  it(
    'shows the message inside the sheet when one section fails, keeps the other sections, and loads the section on Retry',
    async () => {
      files.backupFails = true;
      page();
      fireEvent.click(await screen.findByRole('button', { name: en['settings.open'] }, SLOW));
      const sheet = await screen.findByRole('dialog', { name: en['settings.title'] }, SLOW);
      expect(await within(sheet).findByText(en['load.failed'], {}, SLOW)).toBeInTheDocument();
      expect(within(sheet).getByRole('heading', { name: en['settings.language'] })).toBeInTheDocument();

      files.backupFails = false;
      fireEvent.click(within(sheet).getByRole('button', { name: en['widget.retry'] }));
      expect(await within(sheet).findByRole('button', { name: 'Save to a file' }, SLOW)).toBeInTheDocument();
      expect(within(sheet).queryByText(en['load.failed'])).toBeNull();
    },
    TEST_LIMIT,
  );
});
