// The generated service worker's install step, run on its own with a stand-in for the worker's globals.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(import.meta.dirname, '..', 'scripts', 'sw-runtime.js'), 'utf8');

function install(answer: (path: string) => { ok: boolean; status: number }) {
  const listeners: Record<string, (event: { waitUntil: (work: Promise<unknown>) => void }) => void> = {};
  const saved: string[] = [];
  const asked: Array<{ path: string; cache: string }> = [];
  const self = {
    addEventListener: (type: string, listener: never) => (listeners[type] = listener),
    location: { origin: 'https://fnx.tools' },
  };
  const caches = { open: async () => ({ put: async (path: string) => void saved.push(path) }) };
  class FakeRequest {
    constructor(
      public path: string,
      public init: { cache: string },
    ) {}
  }
  const fetchStub = async (request: FakeRequest) => {
    const path = new URL(request.path).pathname;
    asked.push({ path, cache: request.init.cache });
    return answer(path);
  };
  new Function('self', 'caches', 'Request', 'fetch', 'VERSION', 'CORE', 'LISTED', source)(
    self,
    caches,
    FakeRequest,
    fetchStub,
    'v1',
    ['/', '/index.html'],
    [],
  );
  let work: Promise<unknown> = Promise.resolve();
  listeners.install?.({ waitUntil: (promise) => (work = promise) });
  return { work: () => work, saved, asked };
}

describe('the service worker install', () => {
  it('asks the network for each opening file, past the browser cache, and saves it', async () => {
    const run = install(() => ({ ok: true, status: 200 }));
    await run.work();
    expect(run.asked).toEqual([
      { path: '/', cache: 'reload' },
      { path: '/index.html', cache: 'reload' },
    ]);
    expect(run.saved).toEqual(['/', '/index.html']);
  });

  it('fails the install when an opening file does not answer', async () => {
    const run = install((path) => ({ ok: path !== '/index.html', status: 404 }));
    await expect(run.work()).rejects.toThrow('/index.html answered 404');
  });
});
