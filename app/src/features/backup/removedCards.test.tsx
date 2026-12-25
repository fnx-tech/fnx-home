import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { SNAPSHOT_FORMAT } from '../../platform/store/snapshot';
import { BackupSettings } from './BackupSettings';
import ar from './words/ar.json';
import en from './words/en.json';

const leaving = vi.hoisted(() => ({ cards: [] as { id: string; name: string; private: boolean }[] }));

// What removedCards finds is tested beside it; this file tests how the restore window draws what it returns.
vi.mock('../../platform/store/addedCards', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../platform/store/addedCards')>()),
  removedCards: () => leaving.cards,
}));

afterEach(cleanup);

const EMPTY_FILE = JSON.stringify({
  format: SNAPSHOT_FORMAT,
  version: 1,
  createdAt: '',
  includesFiles: false,
  includesPrivate: false,
  values: [],
  files: [],
  folders: [],
  rememberedFolders: [],
});

async function open(locale = 'en') {
  const { container } = render(
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <BackupSettings store={createDeviceStore(createMemoryBackend())} reload={() => {}} locale={locale} showCloud={false} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>,
  );
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file input');
  fireEvent.change(input, { target: { files: [new File([EMPTY_FILE], 'fnx.json', { type: 'application/json' })] } });
  return screen.findByRole('alertdialog');
}

describe('the restore window names the cards it removes', () => {
  it('has its heading in English and Arabic', () => {
    expect(en['backup.confirm.removed']).toBe('Cards this file removes from the page');
    expect(ar['backup.confirm.removed']).toBe('بطاقات سيزيلها هذا الملف من الصفحة');
  });

  it('lists the cards under their own heading', async () => {
    leaving.cards = [
      { id: 'store-widget-2', name: 'Prayer board', private: false },
      { id: 'store-widget-3', name: 'Quran timer', private: false },
    ];
    const dialog = await open();
    expect(within(dialog).getByText(en['backup.confirm.removed'])).toBeInTheDocument();
    expect(within(dialog).getByText('Prayer board')).toBeInTheDocument();
    expect(within(dialog).getByText('Quran timer')).toBeInTheDocument();
  });

  it('draws no heading when no card leaves, and speaks Arabic', async () => {
    leaving.cards = [];
    const none = await open();
    expect(within(none).queryByText(en['backup.confirm.removed'])).toBeNull();
    cleanup();
    leaving.cards = [{ id: 'store-widget-2', name: 'ساعتي', private: false }];
    const dialog = await open('ar');
    expect(within(dialog).getByText(ar['backup.confirm.removed'])).toBeInTheDocument();
  });
});
