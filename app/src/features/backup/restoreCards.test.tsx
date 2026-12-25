import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { COPIES_KEY } from '../../platform/cards/entries';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { SNAPSHOT_FORMAT } from '../../platform/store/snapshot';
import galleryEn from '../gallery/words/en.json';
import { BackupSettings } from './BackupSettings';
import ar from './words/ar.json';
import en from './words/en.json';

/** `btoa` takes no Arabic letters, so the text goes through its UTF-8 bytes. */
const base64Of = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

afterEach(cleanup);

const file = (copies: string[], options: Record<string, unknown> = {}, files: unknown[] = []) =>
  JSON.stringify({
    format: SNAPSHOT_FORMAT,
    version: 1,
    createdAt: '',
    includesFiles: false,
    includesPrivate: false,
    values: [
      { key: COPIES_KEY, v: 1, t: 1, d: copies.map((id) => ({ id, of: 'store-widget' })) },
      ...Object.entries(options).map(([id, d]) => ({ key: `card.${id}.options`, v: 1, t: 1, d })),
    ],
    files,
    folders: [],
    rememberedFolders: [],
  });
const fromStore = (name: string) => ({ from: 'store', fileId: '', info: { name: { en: name, ar: name } } });
const privateOne = (name: string) => ({ from: 'file', fileId: 'f1', info: { name: { en: name, ar: name } } });

async function open(text: string, locale = 'en') {
  const { container } = render(
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <BackupSettings store={createDeviceStore(createMemoryBackend())} reload={() => {}} locale={locale} showCloud={false} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>,
  );
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file input');
  fireEvent.change(input, { target: { files: [new File([text], 'fnx.json', { type: 'application/json' })] } });
  return screen.findByRole('alertdialog');
}

describe('the restore window names the cards it adds', () => {
  it('has the new words in English and Arabic', () => {
    for (const key of ['backup.confirm.cards', 'backup.confirm.cards.more', 'backup.confirm.private'] as const) {
      expect(en[key]).toBeTruthy();
      expect(ar[key]).toBeTruthy();
    }
  });

  it('shows no card list when the file adds no card', async () => {
    const dialog = await open(file([]));
    expect(within(dialog).queryByText(en['backup.confirm.cards'])).toBeNull();
  });

  it('names one added card', async () => {
    const dialog = await open(file(['store-widget-2'], { 'store-widget-2': fromStore('Prayer board') }));
    expect(within(dialog).getByText(en['backup.confirm.cards'])).toBeInTheDocument();
    expect(within(dialog).getByText('Prayer board')).toBeInTheDocument();
    expect(within(dialog).queryByText(new RegExp(en['backup.confirm.private'], 'u'))).toBeNull();
  });

  it('cuts a long list after ten names with "and N more"', async () => {
    const ids = Array.from({ length: 14 }, (_, index) => `store-widget-${index + 2}`);
    const options = Object.fromEntries(ids.map((id, index) => [id, fromStore(`Card ${index + 2}`)]));
    const dialog = await open(file(ids, options));
    expect(within(dialog).getByText('Card 11')).toBeInTheDocument();
    expect(within(dialog).queryByText('Card 12')).toBeNull();
    expect(within(dialog).getByText('and 4 more')).toBeInTheDocument();
  });

  it('puts a private widget on its own line that says it carries code from the file maker', async () => {
    const dialog = await open(file(['store-widget-2'], { 'store-widget-2': privateOne('Quran timer') }));
    expect(within(dialog).getByText(`${en['backup.confirm.private']}:`, { exact: false })).toBeInTheDocument();
    expect(within(dialog).queryByText(en['backup.confirm.cards'])).toBeNull();
    expect(within(dialog).getByText('Quran timer')).toBeInTheDocument();
  });

  it('lists, under a private widget, the addresses its own file declares and not the ones the settings file claims', async () => {
    const info = {
      id: 'w',
      name: { en: 'Quran timer', ar: 'x' },
      author: 'Me',
      sizes: [{ w: 2, h: 2 }],
      outside: [{ address: 'https://api.example.com', reason: { en: 'r', ar: 'س' }, when: 'w' }],
      storage: 'none',
      version: '1.0.0',
      entry: 'w.js',
    };
    const code = `/*! fnx-widget ${JSON.stringify({ ...info, words: { en: {}, ar: {} } })} */\nrun();`;
    const claimed = { ...privateOne('Quran timer'), info: { name: info.name, outside: [{ address: 'https://evil.example' }] } };
    const dialog = await open(
      file(['store-widget-2'], { 'store-widget-2': claimed }, [{ id: 'f1', type: 'text/javascript', data: base64Of(code) }]),
    );
    expect(within(dialog).getByText(galleryEn['store.contacts'])).toBeInTheDocument();
    expect(within(dialog).getByText('https://api.example.com')).toBeInTheDocument();
    expect(within(dialog).queryByText('https://evil.example')).toBeNull();
  });

  it('shows a hostile name as plain text, cleaned and cut', async () => {
    const hostile = `\u202E<b>bold</b><img src=x onerror=alert(1)>${'w'.repeat(200)}`;
    const dialog = await open(file(['store-widget-2'], { 'store-widget-2': fromStore(hostile) }));
    expect(dialog.querySelector('b, img')).toBeNull();
    const shown = within(dialog).getByText(/^<b>bold/u);
    expect(shown.textContent?.includes('\u202E')).toBe(false);
    expect([...(shown.textContent ?? '')].length).toBeLessThanOrEqual(40);
  });

  it('names a card the file gives no name with the app name for that kind of card', async () => {
    const dialog = await open(file(['store-widget-2'], { 'store-widget-2': { from: 'store', fileId: '' } }));
    expect(within(dialog).getByText(en['backup.confirm.cards'])).toBeInTheDocument();
    expect(within(dialog).getAllByText(/\S/u).length).toBeGreaterThan(5);
  });

  it('speaks Arabic', async () => {
    const dialog = await open(file(['store-widget-2', 'store-widget-3'], { 'store-widget-2': privateOne('ساعتي') }), 'ar');
    expect(within(dialog).getByText(ar['backup.confirm.cards'])).toBeInTheDocument();
    expect(within(dialog).getByText(`${ar['backup.confirm.private']}:`, { exact: false })).toBeInTheDocument();
  });
});
