import { describe, expect, it } from 'vitest';
import { createExtensionBridge } from './bridge';

type Listener = (event: { source: unknown; origin: string; data: unknown }) => void;

/** A page window with an extension behind it: `respond` is the content script, or absent when no extension is installed. */
function page(respond?: (request: Record<string, unknown>) => unknown) {
  const listeners = new Set<Listener>();
  const sent: { message: Record<string, unknown>; origin: string }[] = [];
  const target = {
    location: { origin: 'https://fnx.tools' },
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    postMessage: (message: Record<string, unknown>, origin: string) => {
      sent.push({ message, origin });
      if (!respond) return;
      const data = respond(message);
      if (data !== undefined) queueMicrotask(() => emit(data));
    },
  };
  const emit = (data: unknown, over: { source?: unknown; origin?: string } = {}) => {
    for (const listener of [...listeners]) listener({ source: target, origin: 'https://fnx.tools', data, ...over });
  };
  return { target: target as unknown as Window, sent, emit, listeners };
}

const answer = (request: Record<string, unknown>, data: Record<string, unknown>) => ({
  source: 'fnx-extension',
  version: 1,
  id: request.id,
  type: request.type,
  ok: true,
  ...data,
});

describe('the page side of the extension bridge', () => {
  it('sends requests to its own origin and reads the answer with the same id', async () => {
    const { target, sent } = page((request) => answer(request, { extensionVersion: '0.1.0', browser: 'firefox' }));
    const bridge = createExtensionBridge({ target });
    expect(await bridge.hello()).toEqual({ ok: true, data: { extensionVersion: '0.1.0', browser: 'firefox' } });
    expect(sent[0]).toMatchObject({ origin: 'https://fnx.tools', message: { source: 'fnx-page', version: 1, type: 'hello' } });
    expect(typeof sent[0]?.message.id).toBe('string');
  });

  it('counts as no extension when nobody answers, and stops listening', async () => {
    const { target, listeners } = page();
    const bridge = createExtensionBridge({ target, helloTimeoutMs: 10 });
    expect(await bridge.hello()).toEqual({ ok: false, reason: 'no-extension' });
    expect(listeners.size).toBe(0);
  });

  it('ignores answers from another origin, another window, or another id', async () => {
    const { target, emit, sent } = page();
    const bridge = createExtensionBridge({ target, helloTimeoutMs: 30 });
    const pending = bridge.hello();
    const id = sent[0]?.message.id;
    const hello = { source: 'fnx-extension', version: 1, id, type: 'hello', ok: true, extensionVersion: '9', browser: 'chrome' };
    emit(hello, { origin: 'https://evil.example' });
    emit(hello, { source: {} });
    emit({ ...hello, id: 'other' });
    emit({ ...hello, source: 'someone-else' });
    expect(await pending).toEqual({ ok: false, reason: 'no-extension' });
  });

  it('reads the extension errors, and an answer of the wrong shape as a failure', async () => {
    const { target } = page((request) => {
      if (request.type === 'bookmarks.folders') return { ...answer(request, {}), ok: false, error: 'permission-needed' };
      if (request.type === 'bookmarks.list') return answer(request, { folder: { id: '1' }, bookmarks: 'nope' });
      return answer(request, { permission: 'maybe' });
    });
    const bridge = createExtensionBridge({ target });
    expect(await bridge.folders()).toEqual({ ok: false, reason: 'permission-needed' });
    expect(await bridge.list('1')).toEqual({ ok: false, reason: 'failed' });
    expect(await bridge.permission()).toEqual({ ok: false, reason: 'failed' });
  });

  it("lists folders and a folder's bookmarks, and asks for the permission window", async () => {
    const folder = { id: '12', title: 'News', path: ['Bar', 'News'], count: 2 };
    const bookmark = { id: '20', title: 'A', url: 'https://a.example/' };
    const { target, sent } = page((request) => {
      switch (request.type) {
        case 'bookmarks.folders':
          return answer(request, { folders: [folder] });
        case 'bookmarks.list':
          return answer(request, { folder: { id: '12', title: 'News' }, bookmarks: [bookmark] });
        case 'bookmarks.request-permission':
          return answer(request, { requested: true });
        default:
          return answer(request, { permission: 'granted' });
      }
    });
    const bridge = createExtensionBridge({ target });
    expect(await bridge.folders()).toEqual({ ok: true, data: [folder] });
    expect(await bridge.list('12')).toEqual({ ok: true, data: { folder: { id: '12', title: 'News' }, bookmarks: [bookmark] } });
    expect(sent.at(-1)?.message).toMatchObject({ type: 'bookmarks.list', folderId: '12' });
    expect(await bridge.requestPermission()).toEqual({ ok: true, data: true });
    expect(await bridge.permission()).toEqual({ ok: true, data: 'granted' });
  });
});
