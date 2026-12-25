import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { artSize, buildLearnPages, isLearnFile, learnOutputName, learnPlugin, parseMeta } from '../scripts/learn-plugin';
import { isIndexPage, TOOL_LIST_MARKER } from '../scripts/seo-plugin';

// vitest runs from app/
const realLearn = path.resolve(process.cwd(), 'learn');

const meta = (overrides: Record<string, unknown> = {}) => ({
  title: { en: 'Sample <one>', ar: 'مثال' },
  description: { en: 'English description of the sample page.', ar: 'وصف المثال بالعربية.' },
  ready: true,
  checked: '2026-12-18',
  outside: [],
  others: [],
  ...overrides,
});

let folder: string | undefined;
afterEach(() => {
  if (folder) fs.rmSync(folder, { recursive: true, force: true });
  folder = undefined;
});

function makeLearn(
  pages: Record<string, { meta: unknown; en?: string; ar?: string; route?: string }>,
  shared: Record<string, string> = {},
): string {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fnx-learn-'));
  fs.copyFileSync(path.join(realLearn, 'template.html'), path.join(folder, 'template.html'));
  for (const [slug, page] of Object.entries(pages)) {
    fs.mkdirSync(path.join(folder, slug), { recursive: true });
    fs.writeFileSync(path.join(folder, slug, 'meta.json'), JSON.stringify(page.meta), 'utf8');
    if (page.en !== undefined) fs.writeFileSync(path.join(folder, slug, 'en.html'), page.en, 'utf8');
    if (page.ar !== undefined) fs.writeFileSync(path.join(folder, slug, 'ar.html'), page.ar, 'utf8');
    if (page.route !== undefined) fs.writeFileSync(path.join(folder, slug, 'route.svg'), page.route, 'utf8');
  }
  fs.mkdirSync(path.join(folder, '_shared'), { recursive: true });
  for (const [file, text] of Object.entries(shared)) fs.writeFileSync(path.join(folder, '_shared', file), text, 'utf8');
  return folder;
}

const ready = {
  meta: meta(),
  en: '<ol class="steps"><li id="a">One</li></ol>{{shared:docker}}',
  ar: '<ol class="steps"><li id="a">واحد</li></ol>{{shared:docker}}',
};
const shared = { 'docker.en.html': '<p>Install Docker.</p>', 'docker.ar.html': '<p>ثبّت Docker.</p>' };

describe('the learn page builder', () => {
  it('builds a page for each ready slug, none for a draft, and the SEO plugin leaves them alone', () => {
    const learnDir = makeLearn({ done: ready, draft: { ...ready, meta: meta({ ready: false }) } }, shared);

    const built = buildLearnPages(learnDir, { readyOnly: true });
    expect(built.map((page) => page.slug)).toEqual(['done']);
    const html = built[0]?.html ?? '';
    expect(html).toContain('<link rel="canonical" href="https://fnx.tools/learn/done/" />');
    expect(html).toContain('data-lang="en"');
    expect(html).toContain('data-lang="ar"');
    expect(html).toContain('<p>Install Docker.</p>');
    expect(html).toContain('<p>ثبّت Docker.</p>');
    expect(html).not.toContain('{{');

    expect(buildLearnPages(learnDir, { readyOnly: false }).map((page) => page.slug)).toEqual(['done', 'draft']);

    const appIndex = path.resolve(process.cwd(), 'index.html');
    expect(isIndexPage(path.join(process.cwd(), 'learn', 'done', 'index.html'), appIndex)).toBe(false);
    expect(html).not.toContain(TOOL_LIST_MARKER);
  });

  it('escapes text that goes into the head tags', () => {
    const html = buildLearnPages(makeLearn({ done: ready }, shared), { readyOnly: true })[0]?.html ?? '';
    expect(html).toContain('<title>Sample &lt;one&gt; | fnx.tools</title>');
  });

  it('fails with the page named, never skips quietly', () => {
    expect(() => buildLearnPages(makeLearn({ done: { meta: meta(), en: '<p>x</p>' } }), { readyOnly: true })).toThrow(
      /learn\/done: ar\.html is missing/,
    );
    expect(() => buildLearnPages(makeLearn({ done: { ...ready, en: '{{shared:nope}}' } }, shared), { readyOnly: true })).toThrow(
      /learn\/done\/en\.html: unknown shared step "nope"/,
    );
    expect(() =>
      buildLearnPages(makeLearn({ done: { ...ready, meta: meta({ others: ['ghost'] }) } }, shared), { readyOnly: true }),
    ).toThrow(/learn\/done\/meta\.json: "others" names "ghost"/);
    expect(() =>
      buildLearnPages(
        makeLearn({ done: { ...ready, meta: meta({ others: ['draft'] }) }, draft: { ...ready, meta: meta({ ready: false }) } }, shared),
        {
          readyOnly: true,
        },
      ),
    ).toThrow(/learn\/done\/meta\.json: "others" names "draft", which is not ready/);
    expect(() => parseMeta('done', meta({ title: { en: 'Only English', ar: '' } }))).toThrow(
      /learn\/done: a ready page needs its ar title/,
    );
    expect(parseMeta('done', meta({ ready: false, title: { en: '', ar: '' } })).ready).toBe(false);
    expect(() => parseMeta('done', { ...meta(), ready: 'yes' })).toThrow(/learn\/done\/meta\.json: "ready"/);
  });

  it('writes the page script and style under learn/, and every other file under assets/', () => {
    expect(learnOutputName('/app/learn/learn.js', 'assets/x')).toBe('learn/[name]-[hash][extname]');
    expect(learnOutputName('C:\\app\\learn\\learn.css', 'assets/x')).toBe('learn/[name]-[hash][extname]');
    expect(learnOutputName('/app/src/main.tsx', 'assets/x')).toBe('assets/x');
    expect(learnOutputName(undefined, 'assets/x')).toBe('assets/x');
  });

  it('the dev server sends /learn/<slug> to /learn/<slug>/ with its query, and serves the slash form', async () => {
    const body = '<ol class="steps"><li id="a"><p>Step</p></li></ol>';
    const learnDir = makeLearn({ sample: { meta: meta(), en: body, ar: body } });
    let handler: (request: { url: string; originalUrl: string }, response: unknown, next: () => void) => Promise<void> = async () =>
      undefined;
    const server = {
      watcher: { add: () => undefined, on: () => undefined },
      ws: { send: () => undefined },
      middlewares: {
        use: (fn: typeof handler) => {
          handler = fn;
        },
      },
      transformIndexHtml: async (_url: string, html: string) => html,
    };
    (learnPlugin({ root: path.dirname(learnDir), learnDir }) as unknown as { configureServer: (s: unknown) => void }).configureServer(
      server,
    );
    const ask = async (url: string) => {
      const sent = { status: 200, headers: {} as Record<string, string>, body: '', next: false };
      const response = {
        set statusCode(value: number) {
          sent.status = value;
        },
        setHeader: (name: string, value: string) => {
          sent.headers[name] = value;
        },
        end: (text?: string) => {
          sent.body = text ?? '';
        },
      };
      await handler({ url, originalUrl: url }, response, () => {
        sent.next = true;
      });
      return sent;
    };

    const bare = await ask('/learn/sample?lang=ar');
    expect(bare.status).toBe(302);
    expect(bare.headers.Location).toBe('/learn/sample/?lang=ar');
    expect((await ask('/learn/sample/')).body).toContain('Step');
    expect((await ask('/learn/ghost')).next).toBe(true);
  });

  it('shows the route drawing under the title with its alt text in each language, and as a silent picture on the cards that link to the page', () => {
    const route = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160"></svg>';
    const alt = { en: 'Your list goes to "your" page.', ar: 'تصل قائمتك إلى صفحتك.' };
    const learnDir = makeLearn(
      { done: { ...ready, meta: meta({ route: alt }), route }, other: { ...ready, meta: meta({ others: ['done'] }) } },
      shared,
    );
    const [done, other] = buildLearnPages(learnDir, { readyOnly: true });
    const [en, ar] = (done?.html ?? '').match(/<section class="lang"[\s\S]*?<\/section>/g) ?? [];
    const picture = (text: string) => `<img class="route" src="/learn/done/route.svg" alt="${text}" width="640" height="160" />`;
    expect(en).toContain(picture('Your list goes to &quot;your&quot; page.'));
    expect(ar).toContain(picture('تصل قائمتك إلى صفحتك.'));
    expect(en?.indexOf('<h1>')).toBeLessThan(en?.indexOf('class="route"') ?? -1);
    expect(other?.html).toContain(
      '<a href="/learn/done/"><img class="others-art" src="/learn/done/route.svg" alt="" width="640" height="160" loading="lazy" decoding="async" /><span>Sample &lt;one&gt;</span></a>',
    );
    expect(other?.html).not.toContain('class="route"');
    expect(other?.html).not.toContain('{{');
  });

  it('fails when a route drawing has no alt text, alt text has no drawing, or the drawing has no viewBox', () => {
    const route = '<svg viewBox="0 0 640 160"></svg>';
    expect(() => buildLearnPages(makeLearn({ done: { ...ready, route } }, shared), { readyOnly: true })).toThrow(
      /learn\/done: route\.svg needs its alt text/,
    );
    expect(() =>
      buildLearnPages(makeLearn({ done: { ...ready, meta: meta({ route: { en: 'Way', ar: 'طريق' } }) } }, shared), { readyOnly: true }),
    ).toThrow(/learn\/done\/meta\.json: "route" gives alt text, but there is no route\.svg/);
    expect(() => parseMeta('done', meta({ route: { en: 'Only English' } }))).toThrow(
      /learn\/done\/meta\.json: "route" needs an "en" and an "ar" text/,
    );
    expect(() =>
      buildLearnPages(makeLearn({ done: { ...ready, meta: meta({ route: { en: 'Way', ar: 'طريق' } }), route: '<svg></svg>' } }, shared), {
        readyOnly: true,
      }),
    ).toThrow(/learn\/done\/route\.svg: the drawing needs a viewBox/);
    expect(artSize('x.svg', '<svg width="1" viewBox="10 -4 430.5 344">')).toEqual({ width: 430.5, height: 344 });
    expect(() => artSize('x.svg', '<svg viewBox="0 0 0 160">')).toThrow(/x\.svg: the drawing needs a viewBox/);
  });

  it('writes every picture under learn/ beside the page style, never under assets/, and never inlines one into the page', () => {
    for (const file of [
      'learn/_shared/shots/store-en-dark.webp',
      '/app/learn/github-file/route.svg',
      'C:\\app\\learn\\_shared\\art\\sky.svg',
    ]) {
      expect(isLearnFile(file), file).toBe(true);
      expect(learnOutputName(file, 'assets/x')).toBe('learn/[name]-[hash][extname]');
    }
    expect(learnOutputName('learn/learn.css', 'assets/x')).toBe('learn/[name]-[hash][extname]');
    for (const file of ['/app/public/og.png', '/app/src/learn.svg', '/app/learn/notes.txt', 'learn/github-file/README.md', undefined]) {
      expect(isLearnFile(file), String(file)).toBe(false);
    }
    const plugin = learnPlugin({ root: process.cwd(), learnDir: realLearn }) as unknown as {
      config: (
        config: unknown,
        env: { command: string },
      ) => { build: { assetsInlineLimit: (file: string) => boolean | undefined } } | undefined;
    };
    const limit = plugin.config({}, { command: 'build' })?.build.assetsInlineLimit;
    expect(limit?.('/app/learn/_shared/art/rule.svg')).toBe(false);
    expect(limit?.('/app/src/icon.svg')).toBeUndefined();
  });
});
