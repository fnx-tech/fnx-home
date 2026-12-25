import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listFiles, openingFiles, planCache, serviceWorkerSource, versionOf, writeServiceWorker } from '../../../scripts/build-sw.mjs';

const INDEX_HTML = `<!doctype html><html><head>
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="manifest" href="/manifest.webmanifest" />
<script type="module" crossorigin src="/assets/index-AAAA1111.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-BBBB2222.js">
<link rel="stylesheet" crossorigin href="/assets/index-CCCC3333.css">
<link rel="preconnect" href="https://elsewhere.test/x.js">
<link rel="alternate" href="//cdn.test/y.js">
</head><body><div id="root"></div></body></html>`;

const FILES = [
  '/assets/index-AAAA1111.js',
  '/assets/vendor-BBBB2222.js',
  '/assets/index-CCCC3333.css',
  '/assets/ClockCard-DDDD4444.js',
  '/assets/BackgroundSection-EEEE5555.js',
  '/icon.svg',
  '/manifest.webmanifest',
  '/favicons/my site.png',
  '/index.html',
];

let dist: string | undefined;
afterEach(() => {
  if (dist) rmSync(dist, { recursive: true, force: true });
  dist = undefined;
});

function makeDist(files: Record<string, string>): string {
  dist = mkdtempSync(join(tmpdir(), 'fnx-dist-'));
  for (const [file, text] of Object.entries(files)) {
    const full = join(dist, file);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, text);
  }
  return dist;
}

describe('the cache list', () => {
  it('finds what the page loads to open, on our own site only', () => {
    expect(openingFiles(INDEX_HTML)).toEqual([
      '/icon.svg',
      '/manifest.webmanifest',
      '/assets/index-AAAA1111.js',
      '/assets/vendor-BBBB2222.js',
      '/assets/index-CCCC3333.css',
    ]);
  });

  it('saves the opening files at install and lists every file', () => {
    const { core, listed } = planCache(FILES, INDEX_HTML);
    expect(core).toEqual([
      '/',
      '/index.html',
      '/icon.svg',
      '/manifest.webmanifest',
      '/assets/index-AAAA1111.js',
      '/assets/vendor-BBBB2222.js',
      '/assets/index-CCCC3333.css',
    ]);
    expect(core).not.toContain('/assets/ClockCard-DDDD4444.js');
    expect(listed).toContain('/assets/ClockCard-DDDD4444.js');
    expect(listed).toContain('/favicons/my%20site.png');
    expect(listed).toHaveLength(FILES.length);
  });

  it('leaves out source maps and the service worker itself', () => {
    const built = makeDist({ 'index.html': INDEX_HTML, 'assets/a-1.js': 'a', 'assets/a-1.js.map': '{}', 'sw.js': 'old' });
    expect(listFiles(built)).toEqual(['/assets/a-1.js', '/index.html']);
  });

  it('leaves out the learn pages', () => {
    const files = { 'index.html': INDEX_HTML, 'assets/a-1.js': 'a' };
    const without = makeDist(files);
    expect(listFiles(without)).toEqual(['/assets/a-1.js', '/index.html']);
    const versionWithout = writeServiceWorker(without).version;
    rmSync(without, { recursive: true, force: true });

    const withLearn = makeDist({ ...files, 'learn/a/index.html': '<p>steps</p>', 'learn/assets/learn-1.js': 'x' });
    expect(listFiles(withLearn)).toEqual(['/assets/a-1.js', '/index.html']);
    expect(writeServiceWorker(withLearn).version).toBe(versionWithout);
  });

  it("leaves out the copies of index.html that carry a page's own head", () => {
    const built = makeDist({ 'index.html': INDEX_HTML, 'about/index.html': 'a', 'extension/index.html': 'e', 'make-home/index.html': 'm' });
    expect(listFiles(built)).toEqual(['/index.html']);
  });

  it('gives a new version name when any file changes', () => {
    const a = versionOf([['/a.js', 'one']]);
    expect(versionOf([['/a.js', 'one']])).toBe(a);
    expect(versionOf([['/a.js', 'two']])).not.toBe(a);
    expect(versionOf([['/b.js', 'one']])).not.toBe(a);
  });
});

describe('the generated sw.js', () => {
  it('lists every hashed file of the build and no outside address', () => {
    const built = makeDist({
      'index.html': INDEX_HTML,
      'icon.svg': '<svg/>',
      'manifest.webmanifest': '{}',
      'assets/index-AAAA1111.js': 'a',
      'assets/vendor-BBBB2222.js': 'b',
      'assets/index-CCCC3333.css': 'c',
      'assets/ClockCard-DDDD4444.js': 'd',
    });
    writeServiceWorker(built);
    const text = readFileSync(join(built, 'sw.js'), 'utf8');
    const hashed = listFiles(built).filter((file) => /-[A-Za-z0-9_]{8}\./.test(file));
    expect(hashed).toHaveLength(4);
    for (const file of hashed) expect(text).toContain(`"${file}"`);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toContain('elsewhere.test');
  });
});

// The worker's own behaviour, run against a small fake of its world.
function boot(
  version: string,
  core: string[],
  listed: string[],
  network: (path: string) => Promise<unknown>,
  shared = new Map<string, Map<string, unknown>>(),
) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const openPage = (url: string) => ({ url, navigate: vi.fn(async () => undefined) });
  const pages = [openPage('https://fnx.test/?home=1'), openPage('https://fnx.test/learn/github-file/')];
  const caches = {
    open: async (name: string) => {
      if (!shared.has(name)) shared.set(name, new Map());
      const store = shared.get(name) as Map<string, unknown>;
      return {
        match: async (key: string) => store.get(key),
        put: async (key: string, response: unknown) => {
          store.set(key, response);
        },
        addAll: async (paths: string[]) => {
          for (const path of paths) store.set(path, await network(path));
        },
      };
    },
    keys: async () => [...shared.keys()],
    delete: async (name: string) => shared.delete(name),
  };
  const self = {
    location: { origin: 'https://fnx.test' },
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      handlers[type] = listener;
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => undefined), matchAll: async () => pages },
  };
  const fetcher = vi.fn(async (request: { url: string } | string) =>
    network(new URL(typeof request === 'string' ? request : request.url).pathname),
  );
  new Function('self', 'caches', 'fetch', serviceWorkerSource({ version, core, listed }))(self, caches, fetcher);

  const wait = async (type: string, event: Record<string, unknown>) => {
    let work: Promise<unknown> | undefined;
    handlers[type]?.({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  };
  const fetchEvent = (url: string, init: { method?: string; mode?: string } = {}) => {
    const respondWith = vi.fn();
    handlers.fetch?.({ request: { method: 'GET', mode: 'cors', url, ...init }, respondWith });
    return { respondWith, answer: async () => respondWith.mock.calls[0]?.[0] as Promise<unknown> };
  };
  return {
    shared,
    self,
    pages,
    fetcher,
    install: () => wait('install', {}),
    activate: () => wait('activate', {}),
    fetchEvent,
    message: (data: unknown) => handlers.message?.({ data }),
  };
}

const reply = (body: string) => ({
  ok: true,
  type: 'basic',
  body,
  clone() {
    return this;
  },
});

describe('the worker', () => {
  const core = ['/', '/index.html', '/assets/index-AAAA1111.js'];
  const listed = [...core, '/assets/ClockCard-DDDD4444.js'];
  const online = async (path: string) => reply(`network ${path}`);

  it('saves the opening files at install and nothing else', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    expect([...(world.shared.get('fnx-app-v1')?.keys() ?? [])]).toEqual(core);
  });

  it('removes its older copies at activation and leaves other caches alone', async () => {
    const shared = new Map<string, Map<string, unknown>>([
      ['fnx-app-v0', new Map()],
      ['other-tool', new Map()],
    ]);
    const world = boot('v1', core, listed, online, shared);
    await world.install();
    await world.activate();
    expect([...shared.keys()].sort()).toEqual(['fnx-app-v1', 'other-tool']);
    expect(world.self.clients.claim).toHaveBeenCalled();
  });

  it('opens the page from the saved copy when offline', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    const offline = boot('v1', core, listed, async () => Promise.reject(new Error('offline')), world.shared);
    const event = offline.fetchEvent('https://fnx.test/?utm=1', { mode: 'navigate' });
    expect(await event.answer()).toMatchObject({ body: 'network /index.html' });
    expect(offline.fetcher).not.toHaveBeenCalled();
  });

  it('opens the extension and homepage pages from the saved copy of index.html when offline', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    const offline = boot('v1', core, listed, async () => Promise.reject(new Error('offline')), world.shared);
    for (const address of [
      'https://fnx.test/extension',
      'https://fnx.test/make-home/?home=1',
      'https://fnx.test/about',
      'https://fnx.test/about/',
    ]) {
      expect(await offline.fetchEvent(address, { mode: 'navigate' }).answer()).toMatchObject({ body: 'network /index.html' });
    }
  });

  it('keeps a listed file the first time it is used, then serves it offline', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    const first = world.fetchEvent('https://fnx.test/assets/ClockCard-DDDD4444.js');
    expect(await first.answer()).toMatchObject({ body: 'network /assets/ClockCard-DDDD4444.js' });
    const offline = boot('v1', core, listed, async () => Promise.reject(new Error('offline')), world.shared);
    const second = offline.fetchEvent('https://fnx.test/assets/ClockCard-DDDD4444.js');
    expect(await second.answer()).toMatchObject({ body: 'network /assets/ClockCard-DDDD4444.js' });
  });

  it('never touches other tools, other sites, our server or non-GET requests', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    expect(world.fetchEvent('https://fnx.test/bentopdf/app.js').respondWith).not.toHaveBeenCalled();
    expect(world.fetchEvent('https://fnx.test/api/prices').respondWith).not.toHaveBeenCalled();
    expect(world.fetchEvent('https://server.test/assets/ClockCard-DDDD4444.js').respondWith).not.toHaveBeenCalled();
    expect(world.fetchEvent('https://fnx.test/assets/index-AAAA1111.js', { method: 'POST' }).respondWith).not.toHaveBeenCalled();
  });

  it('answers an unknown address from the network, and from the saved start page when offline', async () => {
    const world = boot('v1', core, listed, online);
    await world.install();
    expect(await world.fetchEvent('https://fnx.test/no-such-page', { mode: 'navigate' }).answer()).toMatchObject({
      body: 'network /no-such-page',
    });
    const offline = boot('v1', core, listed, async () => Promise.reject(new Error('offline')), world.shared);
    expect(await offline.fetchEvent('https://fnx.test/no-such-page', { mode: 'navigate' }).answer()).toMatchObject({
      body: 'network /index.html',
    });
  });

  it('leaves the learn pages, the widget store and files to the network, and saves no 404 answer', async () => {
    const missing = { ok: false, status: 404, type: 'basic', body: 'page', clone: () => missing };
    const world = boot('v1', core, listed, async (path) => (path === '/assets/ClockCard-DDDD4444.js' ? missing : reply(path)));
    await world.install().catch(() => undefined);
    for (const address of [
      'https://fnx.test/learn/a/',
      'https://fnx.test/widgets/',
      'https://fnx.test/api/prices',
      'https://fnx.test/file.pdf',
    ]) {
      expect(world.fetchEvent(address, { mode: 'navigate' }).respondWith).not.toHaveBeenCalled();
    }
    await world.fetchEvent('https://fnx.test/assets/ClockCard-DDDD4444.js').answer();
    expect(world.shared.get('fnx-app-v1')?.has('/assets/ClockCard-DDDD4444.js')).toBe(false);
  });

  it('waits for the visitor before taking over', () => {
    const world = boot('v1', core, listed, online);
    world.message({ type: 'SOMETHING_ELSE' });
    expect(world.self.skipWaiting).not.toHaveBeenCalled();
    world.message({ type: 'SKIP_WAITING' });
    expect(world.self.skipWaiting).toHaveBeenCalledOnce();
  });
});

describe('a visitor whose saved copy names files the host no longer has', () => {
  const core = ['/', '/index.html'];
  const text = (body: string) => ({ text: async () => body });
  const oldCopy = () =>
    new Map<string, Map<string, unknown>>([
      [
        'fnx-app-v0',
        new Map<string, unknown>([
          ['/index.html', text('<script type="module" crossorigin src="/assets/index-OLD00000.js"></script>')],
          [
            '/assets/index-OLD00000.js',
            text('["assets/VisitorPage-OLD1_111.js","assets/HomePage-OLD2-222.js","assets/Other-OLD33333.js"]'),
          ],
        ]),
      ],
    ]);
  const without = (gone: string[]) => async (path: string) =>
    gone.includes(path) ? { ok: false, status: 404 } : { ...reply(path), status: 200 };

  for (const file of ['/assets/index-OLD00000.js', '/assets/VisitorPage-OLD1_111.js', '/assets/HomePage-OLD2-222.js']) {
    it(`takes over at once and reloads only the app's own pages when ${file} is gone`, async () => {
      const world = boot('v1', core, core, without([file]), oldCopy());
      await world.install();
      expect(world.self.skipWaiting).toHaveBeenCalledTimes(1);
      await world.activate();
      await vi.waitFor(() => expect(world.pages[0]?.navigate).toHaveBeenCalledWith('https://fnx.test/?home=1'));
      expect(world.pages[1]?.navigate).not.toHaveBeenCalled();
    });
  }

  it('waits for the visitor when the old files are still there, and reloads nothing', async () => {
    const world = boot('v1', core, core, without([]), oldCopy());
    await world.install();
    await world.activate();
    expect(world.self.skipWaiting).not.toHaveBeenCalled();
    expect(world.pages[0]?.navigate).not.toHaveBeenCalled();
  });

  it('waits when the host gives no answer about the old files', async () => {
    const world = boot(
      'v1',
      core,
      core,
      async (path) => (path.includes('OLD') ? Promise.reject(new Error('offline')) : reply(path)),
      oldCopy(),
    );
    await world.install();
    expect(world.self.skipWaiting).not.toHaveBeenCalled();
  });
});
