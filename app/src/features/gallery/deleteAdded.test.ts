import { Blob as NodeBlob } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_OPTIONS, type StoreWidgetOptions } from '../../cards/store-widget/options';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { FILES_KEY, FILES_VERSION, type FileArea } from '../../platform/widgets/fileKeeper';
import { deleteCopyAndFile } from './deleteAdded';

const copy = (extra: Partial<StoreWidgetOptions>): StoreWidgetOptions => ({ ...DEFAULT_OPTIONS, id: 'w', ...extra });

function setup(copies: Record<string, StoreWidgetOptions>) {
  const store = createDeviceStore(createMemoryBackend());
  store.write(FILES_KEY, { 'w@1.0.0': 'kept-1' }, FILES_VERSION);
  const removed: string[] = [];
  const files: FileArea = {
    put: async () => 'x',
    get: async () => new NodeBlob(['x']) as unknown as Blob,
    remove: async (id) => void removed.push(id),
  };
  const live = { ...copies };
  const settings = {
    entries: Object.keys(live).map((id) => ({ id, cardId: 'store-widget', label: id, onPage: true })),
    storedOptions: (id: string) => live[id],
    deleteCopy: vi.fn((id: string) => void delete live[id]),
  } as unknown as CardSettings;
  return { settings, store, files, removed, record: () => store.read<Record<string, string>>(FILES_KEY, { version: FILES_VERSION }) };
}

describe('deleting an added widget', () => {
  it('forgets the store file when no other copy runs that version', async () => {
    const made = setup({ a: copy({ from: 'store', version: '1.0.0' }) });
    await deleteCopyAndFile(made.settings, 'a', { store: made.store, files: made.files });
    expect(made.removed).toEqual(['kept-1']);
    expect(made.record()).toEqual({});
  });

  it('keeps the store file while another copy runs that version', async () => {
    const made = setup({ a: copy({ from: 'store', version: '1.0.0' }), b: copy({ from: 'store', version: '1.0.0' }) });
    await deleteCopyAndFile(made.settings, 'a', { store: made.store, files: made.files });
    expect(made.removed).toEqual([]);
    expect(made.record()).toEqual({ 'w@1.0.0': 'kept-1' });
  });

  it('removes a private widget file, but not while a duplicate shares it', async () => {
    const alone = setup({ a: copy({ from: 'link', version: '1.0.0', fileId: 'p1' }) });
    await deleteCopyAndFile(alone.settings, 'a', { store: alone.store, files: alone.files });
    expect(alone.removed).toEqual(['p1']);

    const shared = setup({ a: copy({ from: 'file', fileId: 'p1' }), b: copy({ from: 'file', fileId: 'p1' }) });
    await deleteCopyAndFile(shared.settings, 'a', { store: shared.store, files: shared.files });
    expect(shared.removed).toEqual([]);
  });
});
