// The browser extension (extension/): its message handler, its bookmark shapes and its manifests. The extension's files are
// plain scripts, so they are read as text and run on their own.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const EXTENSION = join(import.meta.dirname, '..', '..', 'extension');
const read = (...parts: string[]) => readFileSync(join(EXTENSION, ...parts), 'utf8');
const json = (...parts: string[]) => JSON.parse(read(...parts)) as Manifest;

interface Manifest {
  manifest_version: number;
  version: string;
  optional_permissions: string[];
  content_scripts: { matches: string[]; js: string[] }[];
  content_security_policy: { extension_pages: string };
  chrome_url_overrides: { newtab: string };
  background: { service_worker: string } | { scripts: string[] };
  chrome_settings_overrides?: { homepage: string };
  host_permissions?: string[];
  icons?: Record<string, string>;
  [key: string]: unknown;
}

const chromeManifest = json('manifest.chrome.json');
const firefoxManifest = json('manifest.firefox.json');
const arMessages = json('_locales', 'ar', 'messages.json');
const enMessages = json('_locales', 'en', 'messages.json');
const bridgeSource = read('src', 'bridge.js');
const bookmarksSource = read('src', 'bookmarks.js');

const files = Object.fromEntries(
  readdirSync(join(EXTENSION, 'src'), { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => [entry.name, read('src', entry.name)]),
);
const shipped = new Set(Object.keys(files));

interface Event {
  source: unknown;
  origin: string;
  data: unknown;
}
interface Bridge {
  createBridge: (deps: {
    windowRef: unknown;
    ask: (request: Record<string, unknown>) => Promise<unknown>;
    reply: (message: Record<string, unknown>, origin: string) => void;
    origins?: string[];
  }) => (event: Event) => Promise<void>;
  PAGE_ORIGINS: string[];
}
interface Node {
  id: string;
  title: string;
  url?: string;
  children?: Node[];
}
interface Bookmarks {
  folderList: (roots: Node[]) => { id: string; title: string; path: string[]; count: number }[];
  bookmarksOf: (children: Node[]) => { id: string; title: string; url: string }[];
}

function load<T>(source: string, name: string): T {
  const scope: Record<string, unknown> = {};
  new Function('globalThis', source)(scope);
  return scope[name] as T;
}

const bridge = load<Bridge>(bridgeSource, 'fnxBridge');
const bookmarks = load<Bookmarks>(bookmarksSource, 'fnxBookmarks');

const PAGE = {};
const request = (over: Record<string, unknown> = {}) => ({ source: 'fnx-page', version: 1, id: 'a1', type: 'hello', ...over });

function setup(answer: unknown = { extensionVersion: '0.1.0', browser: 'chrome' }) {
  const replies: { message: Record<string, unknown>; origin: string }[] = [];
  const ask = vi.fn(async (_request: Record<string, unknown>) => answer);
  const handle = bridge.createBridge({ windowRef: PAGE, ask, reply: (message, origin) => replies.push({ message, origin }) });
  const send = (data: unknown, over: Partial<Event> = {}) => handle({ source: PAGE, origin: 'https://fnx.tools', data, ...over });
  return { ask, replies, send };
}

describe('the extension message handler', () => {
  it('answers a hello to the page, with the request id and type', async () => {
    const { send, replies, ask } = setup();
    await send(request());
    expect(ask).toHaveBeenCalledWith({ type: 'hello' });
    expect(replies).toEqual([
      {
        origin: 'https://fnx.tools',
        message: { source: 'fnx-extension', version: 1, id: 'a1', type: 'hello', ok: true, extensionVersion: '0.1.0', browser: 'chrome' },
      },
    ]);
  });

  it('ignores a message from another origin, another window or a page that is not ours', async () => {
    const { send, replies, ask } = setup();
    await send(request(), { origin: 'https://evil.example' });
    await send(request(), { origin: 'https://fnx.tools.evil.example' });
    await send(request(), { source: {} });
    await send(request(), { source: null });
    expect(ask).not.toHaveBeenCalled();
    expect(replies).toEqual([]);
  });

  it('ignores anything that is not a request of ours, without an answer', async () => {
    const { send, replies, ask } = setup();
    for (const data of [
      null,
      'hello',
      42,
      {},
      request({ source: 'other' }),
      request({ version: 2 }),
      request({ id: 7 }),
      request({ id: 'x'.repeat(101) }),
    ])
      await send(data);
    expect(ask).not.toHaveBeenCalled();
    expect(replies).toEqual([]);
  });

  it('answers an unknown type with bad-request, and never asks the browser', async () => {
    const { send, replies, ask } = setup();
    await send(request({ type: 'bookmarks.delete' }));
    expect(ask).not.toHaveBeenCalled();
    expect(replies[0]?.message).toMatchObject({ ok: false, error: 'bad-request', id: 'a1' });
  });

  it('checks the folder id before it asks for a list', async () => {
    const { send, replies, ask } = setup({ folder: { id: '12', title: 'News' }, bookmarks: [] });
    for (const folderId of [undefined, 12, '', 'a/b', '../x', 'x'.repeat(65)]) await send(request({ type: 'bookmarks.list', folderId }));
    expect(ask).not.toHaveBeenCalled();
    expect(replies.map((reply) => reply.message.error)).toEqual(Array(6).fill('bad-request'));

    await send(request({ type: 'bookmarks.list', folderId: 'abc_12-3', extra: 'dropped' }));
    expect(ask).toHaveBeenCalledWith({ type: 'bookmarks.list', folderId: 'abc_12-3' });
    expect(replies.at(-1)?.message).toMatchObject({ ok: true, folder: { id: '12', title: 'News' } });
  });

  it('passes the background error to the page, and turns a throw into failed', async () => {
    const denied = setup({ error: 'permission-needed' });
    await denied.send(request({ type: 'bookmarks.folders' }));
    expect(denied.replies[0]?.message).toMatchObject({ ok: false, error: 'permission-needed' });

    const replies: Record<string, unknown>[] = [];
    const handle = bridge.createBridge({
      windowRef: PAGE,
      ask: async () => {
        throw new Error('no background');
      },
      reply: (message) => replies.push(message),
    });
    await handle({ source: PAGE, origin: 'https://fnx.tools', data: request() });
    expect(replies[0]).toMatchObject({ ok: false, error: 'failed' });
  });

  it('only trusts https://fnx.tools', () => {
    expect(bridge.PAGE_ORIGINS).toEqual(['https://fnx.tools']);
  });
});

describe('the bookmark shapes', () => {
  const tree: Node[] = [
    {
      id: '0',
      title: '',
      children: [
        {
          id: '1',
          title: 'Bookmarks bar',
          children: [
            { id: '10', title: 'Site', url: 'https://example.com/' },
            { id: '11', title: 'Script', url: 'javascript:alert(1)' },
            { id: '12', title: 'News', children: [{ id: '20', title: '', url: 'http://news.example/' }] },
          ],
        },
      ],
    },
  ];

  it('lists every folder with its path and the web bookmarks directly in it', () => {
    expect(bookmarks.folderList(tree)).toEqual([
      { id: '1', title: 'Bookmarks bar', path: ['Bookmarks bar'], count: 1 },
      { id: '12', title: 'News', path: ['Bookmarks bar', 'News'], count: 1 },
    ]);
  });

  it('keeps only web addresses, in order, and names an untitled one by its address', () => {
    expect(bookmarks.bookmarksOf(tree[0]?.children?.[0]?.children ?? [])).toEqual([
      { id: '10', title: 'Site', url: 'https://example.com/' },
    ]);
    expect(bookmarks.bookmarksOf([{ id: '20', title: '', url: 'http://news.example/' }])[0]?.title).toBe('http://news.example/');
  });

  it('gives at most 200 bookmarks', () => {
    const many = Array.from({ length: 250 }, (_, n) => ({ id: String(n), title: `s${n}`, url: `https://s${n}.example/` }));
    expect(bookmarks.bookmarksOf(many)).toHaveLength(200);
  });
});

describe('the manifests', () => {
  const both = [
    ['chrome', chromeManifest],
    ['firefox', firefoxManifest],
  ] as const;

  it.each(both)('%s: is Manifest V3 with the bookmarks permission optional and nothing else', (_name, manifest) => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.optional_permissions).toEqual(['bookmarks']);
    expect('permissions' in manifest).toBe(false);
    expect(manifest.content_scripts).toHaveLength(1);
    expect(manifest.content_scripts[0]?.matches).toEqual(['https://fnx.tools/*']);
    expect(manifest.content_security_policy.extension_pages).toBe("script-src 'self'; object-src 'self'");
  });

  it.each(both)('%s: names only files that exist, and loads the handler before the content script', (_name, manifest) => {
    const named = [
      manifest.chrome_url_overrides.newtab,
      ...manifest.content_scripts.flatMap((script) => script.js),
      ...('service_worker' in manifest.background ? [manifest.background.service_worker] : manifest.background.scripts),
      'allow.html',
      'allow.js',
      'bookmarks.js',
    ];
    for (const file of named) expect(shipped.has(file), file).toBe(true);
    expect(manifest.content_scripts[0]?.js).toEqual(['bridge.js', 'content.js']);
  });

  it('keeps remote code out: no script of the extension loads an outside address', () => {
    for (const [name, text] of Object.entries(files)) {
      if (!name.endsWith('.js')) continue;
      expect(text, name).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|eval)\s*\(|import\s*\(|importScripts\(\s*['"]https?:/);
    }
  });

  it('only Firefox sets the home page and asks for the page host', () => {
    expect(firefoxManifest.chrome_settings_overrides?.homepage).toBe('https://fnx.tools/');
    expect(firefoxManifest.host_permissions).toEqual(['https://fnx.tools/*']);
    expect('chrome_settings_overrides' in chromeManifest).toBe(false);
    expect('host_permissions' in chromeManifest).toBe(false);
  });

  it.each(both)('%s: gives the four icon sizes, each a PNG of that size that ships', (_name, manifest) => {
    expect(Object.keys(manifest.icons ?? {})).toEqual(['16', '32', '48', '128']);
    for (const [size, path] of Object.entries(manifest.icons ?? {})) {
      const png = readFileSync(join(EXTENSION, 'src', path));
      expect(png.readUInt32BE(0)).toBe(0x89504e47);
      expect(png.readUInt32BE(16)).toBe(Number(size));
      expect(png.readUInt32BE(20)).toBe(Number(size));
    }
  });

  it('has the same version in both, and every message key in English and Arabic', () => {
    expect(chromeManifest.version).toBe(firefoxManifest.version);
    expect(Object.keys(arMessages).sort()).toEqual(Object.keys(enMessages).sort());
    for (const key of ['extName', 'extDescription']) expect(key in enMessages).toBe(true);
  });
});

describe('the pack script', () => {
  it('writes one folder and one zip per browser, with the right manifest as manifest.json', () => {
    const out = mkdtempSync(join(tmpdir(), 'fnx-extension-'));
    try {
      for (const [target, manifest] of [
        ['chrome', chromeManifest],
        ['firefox', firefoxManifest],
      ] as const) {
        const zipPath = execFileSync(process.execPath, [join(EXTENSION, 'scripts', 'pack.mjs'), target, '--out', out], {
          encoding: 'utf8',
        }).trim();
        expect(zipPath).toContain(`fnx-tools-${target}-${manifest.version}.zip`);
        const zip = readFileSync(zipPath);
        expect(zip.readUInt32LE(0)).toBe(0x04034b50);
        expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
        for (const name of [
          'manifest.json',
          'bridge.js',
          'content.js',
          '_locales/ar/messages.json',
          'icons/icon16.png',
          'icons/icon128.png',
        ])
          expect(zip.includes(name)).toBe(true);
        expect(JSON.parse(readFileSync(join(out, target, 'manifest.json'), 'utf8'))).toEqual(manifest);
        expect(readdirSync(join(out, target)).sort()).toEqual([
          '_locales',
          'allow.html',
          'allow.js',
          'background.js',
          'bookmarks.js',
          'bridge.js',
          'content.js',
          'icons',
          'manifest.json',
          'newtab.html',
          'newtab.js',
        ]);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe('the mark on the page', () => {
  it('content.js sets it, and both manifests run that script before the page starts', () => {
    const page = document.implementation.createHTMLDocument();
    new Function('document', 'window', 'globalThis', files['content.js'] ?? '')(
      page,
      { addEventListener: () => undefined },
      { fnxBridge: { createBridge: () => () => undefined } },
    );
    expect(page.documentElement.hasAttribute('data-fnx-extension')).toBe(true);
    for (const manifest of [chromeManifest, firefoxManifest])
      expect(manifest.content_scripts[0]).toMatchObject({ run_at: 'document_start' });
  });
});
