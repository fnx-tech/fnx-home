import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceStore } from '../../platform/store/appDeviceStore';
import { fetchAndKeep } from '../../platform/widgets/fileKeeper';
import { sha256Hex } from '../../platform/widgets/fingerprint';
import { card } from './card';
import { DEFAULT_OPTIONS, type StoreWidgetOptions } from './options';
import en from './words/en.json';

const t = (key: string) => (en as Record<string, string>)[key] ?? key;
const CODE = 'window.__widgetRan = 1;';
const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

const info = { name: { en: 'Clock', ar: 'ساعة' }, author: 'Someone', sizes: [{ w: 2, h: 2 }], outside: [] };
const show = (options: StoreWidgetOptions) => (
  <TooltipProvider>{card.render({ w: 2, h: 2, size: undefined, t, language: 'en', options, id: 'store-widget-2' })}</TooltipProvider>
);

async function keptWidget(): Promise<StoreWidgetOptions> {
  const sha256 = await sha256Hex(bytesOf(CODE));
  const file = 'clock/1.0.0.js';
  const kept = await fetchAndKeep({ id: 'clock', version: '1.0.0', file, sha256 }, { fetcher: async () => new Response(bytesOf(CODE)) });
  if (!kept.ok) throw new Error(`the file was not kept: ${kept.reason}`);
  return { ...DEFAULT_OPTIONS, id: 'clock', from: 'store', version: '1.0.0', file, sha256, info };
}

beforeAll(async () => {
  render(show(DEFAULT_OPTIONS));
  await waitFor(() => expect(screen.getByText('No widget set')).toBeInTheDocument(), { timeout: 15000 });
  cleanup();
}, 20000);

beforeEach(() => {
  // jsdom's Blob does not survive fake-indexeddb's copy; Node's does, as the browser's does.
  vi.stubGlobal('Blob', NodeBlob);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('fnx-files');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
});

describe('opening an added widget with no connection', () => {
  it("builds the frame's page from the kept file when fetch always fails", async () => {
    const options = await keptWidget();
    const fetcher = vi.fn(async () => {
      throw new TypeError('no connection');
    });
    vi.stubGlobal('fetch', fetcher);
    render(show(options));
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeNull());
    expect(document.querySelector('iframe')?.getAttribute('srcdoc')).toContain(CODE);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("shows the 'needs a connection' empty state when the kept file is missing and fetch fails", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError('no connection');
    });
    vi.stubGlobal('fetch', fetcher);
    const sha256 = await sha256Hex(bytesOf(CODE));
    render(show({ ...DEFAULT_OPTIONS, id: 'clock', from: 'store', version: '1.0.0', file: 'clock/1.0.0.js', sha256, info }));
    await waitFor(() => expect(screen.getByText('Offline')).toBeInTheDocument());
    expect(document.querySelector('iframe')).toBeNull();
    expect(deviceStore.read('widgets.files', { version: 1 })).toBeUndefined();
  });

  it('on a 2x2 card shows a short title and keeps the long explanation in a popover, with the button in reach', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('no connection');
      }),
    );
    const sha256 = await sha256Hex(bytesOf(CODE));
    render(show({ ...DEFAULT_OPTIONS, id: 'clock', from: 'store', version: '1.0.0', file: 'clock/1.0.0.js', sha256, info }));
    await waitFor(() => expect(screen.getByText('Offline')).toBeInTheDocument());
    expect(screen.queryByText(/has to be downloaded again/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Needs a connection' }));
    await waitFor(() => expect(screen.getByText(/has to be downloaded again/)).toBeInTheDocument());
  });

  it('does not run a kept file whose bytes no longer match the fingerprint; with no connection the widget does not start', async () => {
    const options = await keptWidget();
    const other = await sha256Hex(bytesOf('window.__other = 1;'));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('no connection');
      }),
    );
    render(show({ ...options, sha256: other }));
    await waitFor(() => expect(screen.getByText('Offline')).toBeInTheDocument());
    expect(document.querySelector('iframe')).toBeNull();
    expect(deviceStore.read('widgets.files', { version: 1 })).toEqual({});
  });

  it('forgets a kept file that fails its fingerprint and runs the file downloaded again', async () => {
    const options = await keptWidget();
    const fresh = 'window.__fresh = 1;';
    const sha256 = await sha256Hex(bytesOf(fresh));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(bytesOf(fresh))),
    );
    render(show({ ...options, sha256 }));
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeNull());
    const page = document.querySelector('iframe')?.getAttribute('srcdoc') ?? '';
    expect(page).toContain(fresh);
    expect(page).not.toContain(CODE);
  });
});
