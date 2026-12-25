import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OWN_PAGES, ownPageHeads, renderPageHtml } from '../scripts/page-head-plugin';

// vitest runs from app/
const root = process.cwd();
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const heads = ownPageHeads(root);
const tag = (html: string, pattern: RegExp) => pattern.exec(html)?.[0] ?? '';

describe('the pages that have a head of their own', () => {
  it('are /extension, /make-home and /about', () => {
    expect(heads.map((head) => head.path)).toEqual(['/extension', '/make-home', '/about']);
    expect(OWN_PAGES).toHaveLength(3);
  });

  for (const head of heads) {
    const html = renderPageHtml(index, head);

    it(`${head.path}: own title, description, canonical and og tags, none of the start page's`, () => {
      expect(html).toContain(`<title>${head.title}</title>`);
      expect(tag(html, /<meta\s+name="description"[^>]*>/)).toContain(`content="${head.description}"`);
      expect(tag(html, /<link\s+rel="canonical"[^>]*>/)).toContain(`href="https://fnx.tools${head.path}"`);
      expect(tag(html, /<meta\s+property="og:url"[^>]*>/)).toContain(`content="https://fnx.tools${head.path}"`);
      expect(tag(html, /<meta\s+property="og:title"[^>]*>/)).toContain(`content="${head.title}"`);
      expect(tag(html, /<meta\s+property="og:description"[^>]*>/)).toContain(`content="${head.description}"`);
      expect(html).not.toContain('fnx.tools: free online tools</title>');
    });

    it(`${head.path}: keeps everything else of the start page`, () => {
      expect(html).toContain('src="/src/main.tsx"');
      expect(html).toContain('property="og:image"');
    });
  }

  it('use words that exist on the pages themselves', () => {
    expect(heads[0]?.title).toBe('Install the extension | fnx.tools');
    expect(heads[1]?.title).toBe('Make fnx.tools your homepage');
    expect(heads[2]?.title).toBe('About fnx.tools');
  });

  it('refuse an index.html that lacks a tag to fill', () => {
    expect(() => renderPageHtml('<html><head><title>x</title></head></html>', heads[0] as (typeof heads)[number])).toThrow();
  });
});
