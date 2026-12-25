// The body of the generated sw.js (`build-sw.mjs` puts VERSION, CORE and LISTED in front of it). Plain JavaScript for a
// service worker: no imports, only `self`, `caches` and `fetch`. It keeps the app's own files and nothing else.

const PREFIX = 'fnx-app-';
const CACHE = PREFIX + VERSION;
const LISTED_FILES = new Set(LISTED);
// The app's pages are all drawn by its one index.html, so each is answered from the saved copy of it.
const SHELL_PAGES = new Set(['/', '/index.html', '/about', '/about/', '/extension', '/extension/', '/make-home', '/make-home/']);
// Folders and files the app does not own: a navigation there is never answered with the start page.
const OTHER_PAGES = /^\/(learn|widgets|api|assets)\/|\.[a-z0-9]+$/i;

let rescuing = false;

/** Asks the host whether a file is gone; no answer says nothing about the file. */
function isGone(path) {
  return fetch(new URL(path, self.location.origin).href, { method: 'HEAD', cache: 'no-store' }).then(
    (answer) => answer.status === 404 || answer.status === 410,
    () => false,
  );
}

/**
 * True when an older copy needs a file the host no longer has: its entry script, or the start page that script loads. Such a page is
 * blank and can never ask for the new version.
 */
async function olderCopyIsDead() {
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const cache = await caches.open(name);
    const page = await cache.match('/index.html');
    const tag = page && /<script\b[^>]*\btype="module"[^>]*>/i.exec(await page.text());
    const entry = tag && /\bsrc="(\/[^"]+)"/i.exec(tag[0]);
    if (!entry) continue;
    const script = await cache.match(entry[1]);
    const pages = script ? ((await script.text()).match(/\bassets\/(?:HomePage|VisitorPage)-[\w-]+\.js/g) ?? []) : [];
    const gone = await Promise.all([entry[1], ...new Set(pages.map((file) => `/${file}`))].map(isGone));
    if (gone.includes(true)) return true;
  }
  return false;
}

// The opening files are saved at install. A new version waits until the visitor reloads (the page asks with SKIP_WAITING), unless the older copy is dead.
// `cache: 'reload'` skips the browser's own cache: `addAll` would save an old index.html that cache still holds, and the new version would open on it.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          CORE.map((path) =>
            fetch(new Request(new URL(path, self.location.origin).href, { cache: 'reload' })).then((response) => {
              if (!response.ok) throw new Error(`${path} answered ${response.status}`);
              return cache.put(path, response);
            }),
          ),
        ),
      )
      .then(() => olderCopyIsDead().catch(() => false))
      .then((dead) => {
        rescuing = dead;
        if (dead) return self.skipWaiting();
      }),
  );
});

/** Reloads the app's open pages. Never awaited in `activate`: the reload's own request waits for the activation to end. */
async function reloadPages() {
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    if (SHELL_PAGES.has(new URL(client.url).pathname)) client.navigate(client.url).catch(() => undefined);
  }
}

// Only this app's older copies are removed; another tool on the same site may keep its own caches.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
      .then(() => {
        if (rescuing) void reloadPages();
      }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Answers only the app's own pages and listed files. Everything else (our server, other tools on this site, other
// addresses) goes to the network untouched and is never saved.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    if (SHELL_PAGES.has(url.pathname)) {
      event.respondWith(caches.open(CACHE).then((cache) => cache.match('/index.html').then((hit) => hit || fetch(request))));
    } else if (!OTHER_PAGES.test(url.pathname)) {
      // An unknown address goes to the network first (the host answers it with the start page, status 404); offline it gets the saved start page.
      event.respondWith(
        fetch(request).catch((error) =>
          caches.open(CACHE).then((cache) =>
            cache.match('/index.html').then((hit) => {
              if (hit) return hit;
              throw error;
            }),
          ),
        ),
      );
    }
    return;
  }

  if (!LISTED_FILES.has(url.pathname)) return;
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(url.pathname).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok && response.type === 'basic') cache.put(url.pathname, response.clone());
            return response;
          }),
      ),
    ),
  );
});
