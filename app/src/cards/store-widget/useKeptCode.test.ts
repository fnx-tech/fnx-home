import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAndKeep } from '../../platform/widgets/fileKeeper';
import { sha256Hex } from '../../platform/widgets/fingerprint';
import rules from '../../platform/widgets/rules.json';
import { DEFAULT_OPTIONS, type StoreWidgetOptions } from './options';
import { readSharedReact, useKeptCode } from './useKeptCode';

const REACT_TEXT = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'frame', rules.sharedReact.name), 'utf8');
const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

const infoLine = (extra: Record<string, unknown>) =>
  `/*! fnx-widget ${JSON.stringify({
    id: 'clock',
    name: { en: 'Clock', ar: 'ساعة' },
    author: 'Someone',
    sizes: [{ w: 2, h: 2 }],
    outside: [],
    storage: 'none',
    version: '1.0.0',
    entry: 'dist/widget.js',
    words: { en: {}, ar: {} },
    ...extra,
  })} */\n`;

/** A store widget whose file is already kept on the device. */
async function keptWidget(code: string, version = '1.0.0'): Promise<StoreWidgetOptions> {
  const sha256 = await sha256Hex(bytesOf(code));
  const file = `clock/${version}.js`;
  const kept = await fetchAndKeep({ id: 'clock', version, file, sha256 }, { fetcher: async () => new Response(bytesOf(code)) });
  if (!kept.ok) throw new Error(`the file was not kept: ${kept.reason}`);
  return { ...DEFAULT_OPTIONS, id: 'clock', from: 'store', version, file, sha256 };
}

const serving = (text: string) => vi.fn(async (_address: string | URL | Request) => new Response(bytesOf(text)));

beforeEach(() => {
  // jsdom's Blob does not survive fake-indexeddb's copy; Node's does, as the browser's does.
  vi.stubGlobal('Blob', NodeBlob);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('fnx-files');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
});

describe('the shared React file in a store widget frame', () => {
  it('fetches the file and puts it before the widget code when the info says "react": true', async () => {
    const code = `${infoLine({ react: true })}window.__widgetRan = 1;`;
    const options = await keptWidget(code);
    const fetcher = serving(REACT_TEXT);
    vi.stubGlobal('fetch', fetcher);
    const { result } = renderHook(() => useKeptCode(options, 0));
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0]?.[0])).toMatch(/\/react-19\.3\.js$/);
    const page = result.current.state === 'ready' ? result.current.page : '';
    expect(page).toContain('globalThis');
    expect(page.indexOf('fnxFrameLoader.start')).toBeLessThan(page.indexOf('React'));
    expect(page.indexOf('React')).toBeLessThan(page.indexOf('window.__widgetRan'));
  });

  it('never fetches it for a widget without the field, or with "react": false', async () => {
    for (const [index, extra] of [{}, { react: false }].entries()) {
      const options = await keptWidget(`${infoLine(extra)}window.__widgetRan = 1;`, `1.0.${index}`);
      const fetcher = serving(REACT_TEXT);
      vi.stubGlobal('fetch', fetcher);
      const { result, unmount } = renderHook(() => useKeptCode(options, 0));
      await waitFor(() => expect(result.current.state).toBe('ready'));
      expect(fetcher).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('fails like a widget file that cannot be loaded when the downloaded file has the wrong fingerprint', async () => {
    const options = await keptWidget(`${infoLine({ react: true })}window.__widgetRan = 1;`);
    vi.stubGlobal('fetch', serving(`${REACT_TEXT}\n// changed`));
    const { result } = renderHook(() => useKeptCode(options, 0));
    await waitFor(() => expect(result.current.state).toBe('failed'));
  });

  it('is offline when there is no connection and no kept copy', async () => {
    const options = await keptWidget(`${infoLine({ react: true })}window.__widgetRan = 1;`);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('no connection');
      }),
    );
    const { result } = renderHook(() => useKeptCode(options, 0));
    await waitFor(() => expect(result.current.state).toBe('offline'));
    vi.restoreAllMocks();
  });

  it('uses the kept copy with no connection once it has been downloaded', async () => {
    expect(await readSharedReact({ fetcher: serving(REACT_TEXT) })).toBe(REACT_TEXT);
    const fetcher = vi.fn(async () => {
      throw new TypeError('no connection');
    });
    vi.stubGlobal('fetch', fetcher);
    const options = await keptWidget(`${infoLine({ react: true })}window.__widgetRan = 1;`);
    const { result } = renderHook(() => useKeptCode(options, 0));
    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(fetcher).not.toHaveBeenCalled();
  });
});
