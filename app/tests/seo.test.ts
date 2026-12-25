import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { injectToolList, isIndexPage, renderToolList, TOOL_LIST_MARKER } from '../scripts/seo-plugin';

// vitest runs from app/
const file = (name: string) => path.resolve(process.cwd(), name);
const read = (name: string) => fs.readFileSync(file(name), 'utf8');
const { tools } = JSON.parse(read('src/platform/tools/tools.fixture.json')) as {
  tools: { id: string; path: string; name: { en: string }; summary: { en: string } }[];
};
const built = injectToolList(read('index.html'), tools);

describe('SEO', () => {
  it('has the head tags in the built page', () => {
    expect(built).toContain('<title>fnx.tools: free online tools</title>');
    expect(built).toMatch(/<meta\s+name="description"\s+content="[^"]{50,}"/);
    expect(built).toContain('<link rel="canonical" href="https://fnx.tools/" />');
    for (const property of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image']) {
      expect(built).toContain(`property="${property}"`);
    }
    expect(built).toContain('content="https://fnx.tools/og.png"');
  });

  it('has WebSite JSON-LD that parses', () => {
    const json = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(built)?.[1];
    expect(JSON.parse(json ?? '')).toMatchObject({ '@type': 'WebSite', url: 'https://fnx.tools/' });
  });

  it('lists every tool as a plain link inside #root, hidden from sight', () => {
    expect(tools.length).toBeGreaterThan(0);
    const root = /<div id="root">([\s\S]*?)<\/div>/.exec(built)?.[1] ?? '';
    for (const tool of tools) expect(root).toContain(`<a href="${tool.path}">`);
    expect(root.match(/<a /g)).toHaveLength(tools.length);
    expect(root).toContain('clip-path:inset(50%)');
    expect(built).not.toContain(TOOL_LIST_MARKER);
  });

  it('escapes what it writes, and refuses a page without the marker', () => {
    expect(renderToolList([{ id: 'x', path: '/x/', name: { en: 'A <b> & "C"' }, summary: { en: '1 < 2' } }])).toContain(
      'A &lt;b&gt; &amp; &quot;C&quot;',
    );
    expect(() => injectToolList('<div id="root"></div>', tools)).toThrow(TOOL_LIST_MARKER);
  });

  it('loads nothing from outside (FT-N1): no outside script, style, font, image or manifest in index.html', () => {
    const loaded = [...built.matchAll(/<(script|img|source)\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[2]);
    const linked = [...built.matchAll(/<link\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => !/rel="canonical"/.test(tag))
      .map((tag) => /href="([^"]+)"/.exec(tag)?.[1]);
    for (const address of [...loaded, ...linked]) expect(address, `${address} loads from outside`).not.toMatch(/^(https?:)?\/\//);
    expect(built).not.toMatch(/url\(\s*["']?(https?:)?\/\//);
  });

  it('serves robots.txt, sitemap.xml and a 1200 x 630 og.png', () => {
    expect(read('public/robots.txt')).toContain('Sitemap: https://fnx.tools/sitemap.xml');
    expect(read('public/sitemap.xml')).toContain('<loc>https://fnx.tools/</loc>');
    expect(read('public/sitemap.xml')).toContain('<loc>https://fnx.tools/about</loc>');
    expect(read('public/sitemap.xml')).toContain('<loc>https://fnx.tools/extension</loc>');
    expect(read('public/sitemap.xml')).toContain('<loc>https://fnx.tools/make-home</loc>');
    const png = fs.readFileSync(file('public/og.png'));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});

describe('SEO plugin page filter', () => {
  it('touches only the app index.html and passes every other page through', () => {
    expect(isIndexPage('/app/index.html', '/app/index.html')).toBe(true);
    expect(isIndexPage('C:\\app\\index.html', 'C:/app/index.html')).toBe(true);
    expect(isIndexPage('/app/mockups/home.html', '/app/index.html')).toBe(false);
    expect(isIndexPage('/app/mockups/not-index.html', '/app/index.html')).toBe(false);
    expect(isIndexPage('/app/learn/google-sheets/index.html', '/app/index.html')).toBe(false);
    expect(isIndexPage('/app/mockups/index.html', '/app/index.html')).toBe(false);
    expect(isIndexPage(undefined, '/app/index.html')).toBe(false);
  });
});
