// Loads every script of the build without a browser, the page's own first, and fails when one throws while it loads or when the page
// then throws while drawing or draws nothing. The unit tests run the source, so only this sees a build whose joined files load in a wrong order.
// Usage: node scripts/check-build.mjs [folder]   (default: dist)
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const dist = resolve(process.argv[2] ?? 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const { window } = new JSDOM(html, { url: 'https://fnx.tools/?home=1', pretendToBeVisual: true });

const plain = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.matchMedia = plain;
window.scrollTo = () => {};
class Watcher {
  observe() {}
  unobserve() {}
  disconnect() {}
}
for (const name of ['ResizeObserver', 'IntersectionObserver']) window[name] = Watcher;
for (const name of Object.getOwnPropertyNames(window)) {
  if (!(name in globalThis)) Object.defineProperty(globalThis, name, { configurable: true, get: () => window[name] });
}
for (const name of ['window', 'document', 'navigator', 'location', 'Event', 'CustomEvent', 'EventTarget']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === 'window' ? window : window[name] });
}
// jsdom's addEventListener accepts only its own AbortSignal, not Node's.
for (const name of ['AbortController', 'AbortSignal'])
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: window[name] });
globalThis.fetch = async () => new Response('', { status: 503 });

// jsdom loads no stylesheet and so never fires `load` on a link, which the page waits for before its first draw (Vite's loader for a lazy
// chunk's CSS); each link added to the document is told it has loaded. These, matchMedia, scrollTo, the two observers and jsdom's own AbortController are the only stand-ins.
new window.MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) if (node.localName === 'link') node.dispatchEvent(new window.Event('load'));
  }
}).observe(window.document, { childList: true, subtree: true });

// An error is read from the window (what a browser's `reportError` and an uncaught error reach) and from the process (a rejected promise
// has no window event in jsdom).
const DRAW_LIMIT_MS = Number(process.env.FNX_DRAW_LIMIT_MS) || 10000;
const SETTLE_MS = 500;
const problems = [];
const describe = (error) =>
  String(error?.stack ?? error?.message ?? error)
    .split('\n')
    .slice(0, 3)
    .join(' | ');
window.addEventListener('error', (event) => problems.push(`error: ${describe(event.error ?? event.message)}`));
window.addEventListener('unhandledrejection', (event) => problems.push(`unhandledrejection: ${describe(event.reason)}`));
process.on('unhandledRejection', (reason) => problems.push(`unhandledrejection: ${describe(reason)}`));
process.on('uncaughtException', (error) => problems.push(`error: ${describe(error)}`));

// The process handlers above would swallow a plain throw, so a failure here ends the run itself.
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const root = window.document.getElementById('root');
if (!root) throw new Error('index.html has no #root.');
const before = root.innerHTML;
const drawn = new Promise((resolve) => {
  const watcher = new window.MutationObserver(() => {
    if (root.innerHTML !== before) {
      watcher.disconnect();
      resolve(true);
    }
  });
  watcher.observe(root, { childList: true, subtree: true, characterData: true, attributes: true });
  setTimeout(() => resolve(false), DRAW_LIMIT_MS);
});

const scripts = [...window.document.querySelectorAll('script[type="module"][src]')].map((s) => s.getAttribute('src'));
if (!scripts.length) throw new Error('index.html names no script.');
for (const src of scripts)
  await import(pathToFileURL(join(dist, src)).href).catch((error) => fail(`${src} fails to load: ${describe(error)}`));

const didDraw = await drawn;
await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
if (problems.length) fail(`The page fails while drawing:\n${[...new Set(problems)].slice(0, 10).join('\n')}`);
if (!didDraw) fail(`The page drew nothing in #root within ${DRAW_LIMIT_MS / 1000} seconds.`);

const failed = [];
const files = readdirSync(join(dist, 'assets')).filter((name) => name.endsWith('.js'));
for (const name of files)
  await import(pathToFileURL(join(dist, 'assets', name)).href).catch((error) => failed.push(`${name}: ${error.message}`));
if (failed.length) fail(`${failed.length} files fail to load:\n${failed.slice(0, 20).join('\n')}`);
console.log(`The page draws, and it and its ${files.length} files load.`);
// The page keeps timers running.
process.exit(0);
