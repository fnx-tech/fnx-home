import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { addressOf, type PageHead, titleWithSite } from '../src/platform/pageHead/headText.ts';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ESCAPES[character] ?? character);

/** The app's pages other than the start page, each with the English words (keys in its `words/en.json`) its head is made of. */
export const OWN_PAGES = [
  {
    path: '/extension',
    words: 'src/features/pages/words/en.json',
    title: 'pages.ext.title',
    description: 'pages.ext.lead',
    site: 'pages.site.name',
  },
  {
    path: '/make-home',
    words: 'src/features/pages/words/en.json',
    title: 'pages.home.title',
    description: 'pages.home.lead',
    site: 'pages.site.name',
  },
  { path: '/about', words: 'src/features/about/words/en.json', title: 'about.title', description: 'about.lead', site: undefined },
] as const;

/** `html` with the `attribute` of the one tag matching `tag` set to `value`. Fails when the tag or its attribute is missing, so a build never ships a page that kept the start page's. */
function setAttribute(html: string, tag: RegExp, attribute: string, value: string): string {
  const found = tag.exec(html);
  if (!found) throw new Error(`index.html has no tag ${tag}.`);
  const attributePattern = new RegExp(`(\\s${attribute}=")[^"]*(")`);
  if (!attributePattern.test(found[0])) throw new Error(`index.html: the tag ${tag} has no ${attribute}.`);
  // A function, not text: `$&` and `$'` in a title or description are not replacement patterns.
  return html.replace(found[0], () =>
    found[0].replace(attributePattern, (_all, open: string, close: string) => `${open}${escapeHtml(value)}${close}`),
  );
}

/** The start page's `index.html` with the head tags a page of its own has: title, description, canonical and `og:*`. */
export function renderPageHtml(html: string, { path: pagePath, title, description }: PageHead): string {
  const address = addressOf(pagePath);
  const withTitle = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
  if (withTitle === html) throw new Error('index.html has no <title>.');
  let result = withTitle;
  result = setAttribute(result, /<meta\s+name="description"[^>]*>/, 'content', description);
  result = setAttribute(result, /<link\s+rel="canonical"[^>]*>/, 'href', address);
  result = setAttribute(result, /<meta\s+property="og:title"[^>]*>/, 'content', title);
  result = setAttribute(result, /<meta\s+property="og:description"[^>]*>/, 'content', description);
  result = setAttribute(result, /<meta\s+property="og:url"[^>]*>/, 'content', address);
  return result;
}

/** The heads of `OWN_PAGES`, in English, read from the pages' own words. */
export function ownPageHeads(root: string): PageHead[] {
  return OWN_PAGES.map((page) => {
    const words = JSON.parse(fs.readFileSync(path.join(root, page.words), 'utf8')) as Record<string, string>;
    const word = (key: string) => {
      const text = words[key];
      if (text === undefined) throw new Error(`${page.words} has no "${key}".`);
      return text;
    };
    const title = page.site ? titleWithSite(word(page.title), word(page.site)) : titleWithSite(word(page.title), 'fnx.tools');
    return { path: page.path, title, description: word(page.description) };
  });
}

/**
 * Writes `<page>/index.html` for each of `OWN_PAGES` into the build: the start page's file with the page's own title,
 * description, canonical and `og:*`, so a crawler that runs no script sees them. The host serves these files for the page's address.
 */
export function pageHeadPlugin(root: string): Plugin {
  return {
    name: 'fnx-page-heads',
    apply: 'build',
    // After Vite's own HTML step, which is the one that writes index.html into the bundle.
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        // Fenix's Tailwind scan is a build of its own with these plugins and no index.html.
        if (process.env.FENIX_UI_SCAN === '1') return;
        const index = bundle['index.html'];
        if (index?.type !== 'asset') throw new Error('The build has no index.html to copy the page heads from.');
        const html = String(index.source);
        for (const head of ownPageHeads(root)) {
          this.emitFile({ type: 'asset', fileName: `${head.path.slice(1)}/index.html`, source: renderPageHtml(html, head) });
        }
      },
    },
  };
}
