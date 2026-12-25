import { describe, expect, it } from 'vitest';
import { createServerClient } from '../server/client';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { exportSnapshot, NEVER_EXPORTED_KEYS, readSnapshot } from '../store/snapshot';
import { CHOICE_KEY, createUsage, EXTENSION_KEY, readChoice, USAGE_VERSION, VISITOR_KEY, widgetName } from './usage';

const TOOLS = ['pdf-merge', 'image-compress'];

interface Sent {
  url: string;
  init: RequestInit | undefined;
  body: { version: number; visitor: string; events: Array<Record<string, string>> };
}

function setup({
  base = 'https://server.test/api',
  status = 200,
  fail = false,
  seed = 0,
}: {
  base?: string;
  status?: number;
  fail?: boolean;
  seed?: number;
} = {}) {
  const store = createDeviceStore(createMemoryBackend());
  const sent: Sent[] = [];
  const fetcher: typeof fetch = async (url, init) => {
    sent.push({ url: String(url), init, body: JSON.parse(String(init?.body)) });
    if (fail) throw new TypeError('offline');
    return new Response(JSON.stringify({ version: 1, ok: true }), { status });
  };
  const client = createServerClient({ base, fetcher, store });
  let counter = seed;
  const random = (bytes: Uint8Array) => {
    counter += 1;
    bytes.fill(counter * 16 + 10);
    return bytes;
  };
  const usage = createUsage({ store, client, toolIds: () => TOOLS, language: () => 'ar', random });
  return { usage, store, sent };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const visitorOf = (store: ReturnType<typeof setup>['store']) => store.read<string>(VISITOR_KEY, { version: USAGE_VERSION });

describe('usage counting', () => {
  it('counts without asking, and an earlier "no" stays off', () => {
    const { usage, store, sent } = setup();
    expect(usage.enabled()).toBe(true);
    store.write(CHOICE_KEY, 'yes', USAGE_VERSION);
    expect(usage.enabled()).toBe(true);
    store.write(CHOICE_KEY, 'no', USAGE_VERSION);
    expect(usage.enabled()).toBe(false);
    usage.toolOpened('pdf-merge', 'search');
    usage.homeOpened('normal');
    usage.widgetAdded('clock');
    usage.extensionInstalled();
    expect(sent).toEqual([]);
    expect(readChoice('maybe')).toBe('unasked');
  });

  it('is not changed by Do Not Track or Global Privacy Control', async () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
    const { usage, sent } = setup();
    usage.toolOpened('pdf-merge', 'tools-card');
    await flush();
    expect(sent).toHaveLength(1);
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: undefined, configurable: true });
  });

  it('sends a tool opening at once, with its place, and with keepalive', async () => {
    const { usage, sent } = setup();
    usage.toolOpened('pdf-merge', 'tools-dialog');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe('https://server.test/api/usage');
    expect(sent[0]?.init?.method).toBe('POST');
    expect(sent[0]?.init?.keepalive).toBe(true);
    expect(sent[0]?.body).toMatchObject({ version: 1, events: [{ event: 'tool-opened', name: 'pdf-merge', from: 'tools-dialog' }] });
  });

  it('takes every place a tool can be opened from', () => {
    const { usage, sent } = setup();
    for (const from of ['tools-card', 'tools-dialog', 'search', 'visitor-page'] as const) usage.toolOpened('pdf-merge', from);
    expect(sent.map((item) => item.body.events[0]?.from)).toEqual(['tools-card', 'tools-dialog', 'search', 'visitor-page']);
  });

  it('drops a tool id that is not in the tools list', () => {
    const { usage, sent, store } = setup();
    usage.toolOpened('not-a-tool', 'search');
    expect(sent).toEqual([]);
    expect(visitorOf(store)).toBeUndefined();
  });

  it('sends the homepage opening for each kind, and the language as its own request', () => {
    const { usage, sent } = setup();
    for (const kind of ['visitor', 'normal', 'extension', 'home'] as const) usage.homeOpened(kind);
    expect(sent.map((item) => item.body.events[0])).toEqual([
      { event: 'home-opened', from: 'visitor' },
      { event: 'language', from: 'ar' },
      { event: 'home-opened', from: 'normal' },
      { event: 'language', from: 'ar' },
      { event: 'home-opened', from: 'extension' },
      { event: 'language', from: 'ar' },
      { event: 'home-opened', from: 'home' },
      { event: 'language', from: 'ar' },
    ]);
  });

  it('sends a widget added and a widget removed by name', () => {
    const { usage, sent } = setup();
    usage.widgetAdded('clock');
    usage.widgetRemoved('outside');
    expect(sent.map((item) => item.body.events[0])).toEqual([
      { event: 'widget-added', name: 'clock' },
      { event: 'widget-removed', name: 'outside' },
    ]);
  });

  it('names a widget from outside the official list "outside", never its own id', () => {
    expect(widgetName('clock', undefined, 'store-widget')).toBe('clock');
    expect(widgetName('store-widget', { from: 'store', id: 'pomodoro' }, 'store-widget')).toBe('pomodoro');
    expect(widgetName('store-widget', { from: 'link', id: 'my-private-one' }, 'store-widget')).toBe('outside');
    expect(widgetName('store-widget', { from: 'file', id: 'https://example.com/w.js' }, 'store-widget')).toBe('outside');
    expect(widgetName('store-widget', { from: 'store', id: '' }, 'store-widget')).toBe('outside');
    expect(widgetName('store-widget', null, 'store-widget')).toBe('outside');
  });

  it('counts the extension once per device', () => {
    const { usage, sent, store } = setup();
    usage.extensionInstalled();
    usage.extensionInstalled();
    expect(sent.map((item) => item.body.events)).toEqual([[{ event: 'extension-installed' }]]);
    expect(store.read(EXTENSION_KEY, { version: USAGE_VERSION })).toBe(true);
  });
});

describe('the visitor number', () => {
  it('is 16 hexadecimal characters, made at the first event and kept', () => {
    const { usage, sent, store } = setup();
    expect(visitorOf(store)).toBeUndefined();
    usage.widgetAdded('clock');
    usage.widgetAdded('clock');
    const number = visitorOf(store);
    expect(number).toMatch(/^[0-9a-f]{16}$/);
    expect(sent.map((item) => item.body.visitor)).toEqual([number, number]);
  });

  it('is the same for the same browser and another for another', () => {
    const first = setup();
    first.usage.widgetAdded('clock');
    const again = createUsage({
      store: first.store,
      client: createServerClient({ base: 'https://server.test/api', fetcher: async () => new Response('{}'), store: first.store }),
    });
    again.widgetAdded('clock');
    expect(visitorOf(first.store)).toMatch(/^[0-9a-f]{16}$/);
    const other = setup({ seed: 5 });
    other.usage.widgetAdded('clock');
    expect(visitorOf(other.store)).not.toBe(visitorOf(first.store));
  });

  it('comes from crypto.getRandomValues by default', async () => {
    const store = createDeviceStore(createMemoryBackend());
    const sent: string[] = [];
    const client = createServerClient({
      base: 'https://server.test/api',
      store,
      fetcher: async (_url, init) => {
        sent.push(String(init?.body));
        return new Response('{}');
      },
    });
    createUsage({ store, client }).widgetAdded('clock');
    expect(JSON.parse(sent[0] ?? '{}').visitor).toMatch(/^[0-9a-f]{16}$/);
  });

  it('is replaced when the stored one is not 16 hexadecimal characters', () => {
    const { usage, store } = setup();
    store.write(VISITOR_KEY, 'someone@example.com', USAGE_VERSION);
    usage.widgetAdded('clock');
    expect(visitorOf(store)).toMatch(/^[0-9a-f]{16}$/);
  });

  it('off deletes it and sends nothing; on makes a new one', () => {
    const { usage, sent, store } = setup();
    usage.widgetAdded('clock');
    const old = visitorOf(store);
    usage.setEnabled(false);
    expect(visitorOf(store)).toBeUndefined();
    expect(usage.choice()).toBe('no');
    usage.widgetAdded('clock');
    expect(sent).toHaveLength(1);
    usage.setEnabled(true);
    expect(usage.choice()).toBe('yes');
    usage.widgetAdded('clock');
    expect(visitorOf(store)).toMatch(/^[0-9a-f]{16}$/);
    expect(visitorOf(store)).not.toBe(old);
  });

  it('never goes into an export or a backup, and is not read from an imported file', async () => {
    const { usage, store } = setup();
    usage.widgetAdded('clock');
    usage.extensionInstalled();
    expect(NEVER_EXPORTED_KEYS).toContain(VISITOR_KEY);
    expect(NEVER_EXPORTED_KEYS).toContain(EXTENSION_KEY);
    const made = await exportSnapshot({ includePrivate: true, includeFiles: true }, { store });
    expect(made.text).not.toContain(visitorOf(store) ?? 'no-number');
    const forged = JSON.stringify({ ...made.snapshot, values: [{ key: VISITOR_KEY, v: 1, t: 1, d: 'ffffffffffffffff' }] });
    const read = await readSnapshot(forged, { store });
    expect(read.ok && read.values).toEqual([]);
  });
});

describe('sending', () => {
  it('drops a failure silently and queues nothing', async () => {
    const down = setup({ fail: true });
    down.usage.widgetAdded('clock');
    await flush();
    expect(down.sent).toHaveLength(1);
    await flush();
    expect(down.sent).toHaveLength(1);
    const bad = setup({ status: 503 });
    bad.usage.widgetAdded('clock');
    await flush();
    expect(bad.sent).toHaveLength(1);
    bad.usage.widgetAdded('weather');
    expect(bad.sent.map((item) => item.body.events[0]?.name)).toEqual(['clock', 'weather']);
  });

  it('sends nothing when no server base is set', async () => {
    const { usage, sent } = setup({ base: '' });
    usage.toolOpened('pdf-merge', 'search');
    usage.homeOpened('normal');
    await flush();
    expect(sent).toEqual([]);
  });

  it('keeps nothing of the events on the device', () => {
    const { usage, store } = setup();
    usage.toolOpened('pdf-merge', 'search');
    expect(store.keys().sort()).toEqual([VISITOR_KEY]);
  });

  it('removes the keys of the old tally and reports', () => {
    const store = createDeviceStore(createMemoryBackend());
    store.write('privacy.tally', { '2026-10-20': { 'pdf-merge': 2 } }, 1);
    store.write('privacy.reports', [], 1);
    store.write('privacy.usage', 'yes', 1);
    createUsage({ store });
    expect(store.keys()).toEqual(['privacy.usage']);
  });

  it('sends no cookie, no referrer and no header but the content type', async () => {
    const { usage, sent } = setup();
    usage.widgetAdded('clock');
    const init = sent[0]?.init;
    expect(init?.credentials).toBe('omit');
    expect(init?.referrerPolicy).toBe('no-referrer');
    expect(Object.keys(init?.headers ?? {}).sort()).toEqual(['Accept', 'Content-Type']);
    const everything = JSON.stringify([sent[0]?.url, init?.headers, init?.body]);
    expect(everything).not.toContain(navigator.userAgent);
    expect(everything).not.toContain(window.location.host);
  });
});
