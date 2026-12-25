import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLearnPages, type LearnMeta, readLearnPages } from '../scripts/learn-plugin';

// vitest runs from app/
const root = process.cwd();
const learnDir = path.resolve(root, 'learn');
const read = (name: string) => fs.readFileSync(path.resolve(root, name), 'utf8');

interface PageUnderCheck {
  slug: string;
  meta: LearnMeta;
  /** The page body of each language as finished: shared steps inserted. */
  en: string;
  ar: string;
}

const SITE_HOST = 'fnx.tools';
const stepIds = (html: string) => [...html.matchAll(/<li\b[^>]*\bid="([^"]+)"/g)].map((match) => match[1] ?? '');
const codeBlocks = (html: string) => html.match(/<pre\b[^>]*class="code"[^>]*>[\s\S]*?<\/pre>/g) ?? [];
const hostOf = (address: string): string | undefined => {
  if (/^(https?:)?\/\//i.test(address)) return new URL(address.startsWith('//') ? `https:${address}` : address).hostname;
  return undefined;
};

/** Every problem the page has, as text; an empty list means the page passes. */
function problemsOf(page: PageUnderCheck, existingSlugs: readonly string[]): string[] {
  const problems: string[] = [];
  const fail = (text: string) => problems.push(`${page.slug}: ${text}`);

  // 1. the same steps in both languages
  const enIds = stepIds(page.en);
  const arIds = stepIds(page.ar);
  if (enIds.join('|') !== arIds.join('|')) fail(`the steps differ between languages (en: ${enIds.join(',')}; ar: ${arIds.join(',')})`);
  for (const [language, ids] of [
    ['en', enIds],
    ['ar', arIds],
  ] as const) {
    if (new Set(ids).size !== ids.length) fail(`a step id is used twice in ${language}`);
  }

  // 2. code is never translated
  if (codeBlocks(page.en).join('\n') !== codeBlocks(page.ar).join('\n')) fail('the code blocks differ between languages');

  for (const [language, html] of [
    ['en', page.en],
    ['ar', page.ar],
  ] as const) {
    // 3. nothing loads from outside; a link the reader follows names its host in meta.json
    for (const tag of html.match(/<(?:script|img|source|iframe|link|video|audio|embed)\b[^>]*>/gi) ?? []) {
      for (const match of tag.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
        const host = hostOf(match[1] ?? '');
        if (host !== undefined && host !== SITE_HOST) fail(`${language} loads ${match[1]} from outside`);
      }
    }
    if (/url\(\s*["']?(https?:)?\/\//i.test(html)) fail(`${language} has a style url() to an outside address`);
    for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
      const href = match[1] ?? '';
      const host = hostOf(href);
      if (host !== undefined && host !== SITE_HOST && !page.meta.outside.includes(host))
        fail(`${language} links to ${host}, which meta.json "outside" does not list`);
      // 7. a link to another page, or to a step, points to something that exists
      const internal = host === SITE_HOST ? new URL(href).pathname : host === undefined && href.startsWith('/') ? href : undefined;
      const target = internal ? /^\/learn\/([a-z0-9-]+)\//.exec(internal)?.[1] : undefined;
      if (target && !existingSlugs.includes(target)) fail(`${language} links to the page "${target}", which does not exist`);
      if (href.startsWith('#') && href.length > 1 && !html.includes(`id="${href.slice(1)}"`))
        fail(`${language} links to ${href}, which is not on the page`);
    }

    // 5. Western digits
    if (/[\u0660-\u0669\u06F0-\u06F9]/.test(html)) fail(`${language} has an Arabic-Indic or Persian digit`);

    // 8. no leftovers, no empty step
    if (/\{\{\s*(shared:|slug|title|description|body|others|checked)/.test(html) || /\b(TODO|TBD|FIXME)\b|lorem ipsum/i.test(html)) {
      fail(`${language} has leftover template or placeholder text`);
    }
    for (const step of html.matchAll(/<li\b[^>]*\bid="[^"]+"[^>]*>([\s\S]*?)<\/li>/g)) {
      if (!(step[1] ?? '').replace(/<[^>]*>/g, '').trim()) fail(`${language} has an empty step`);
    }
  }

  for (const slug of page.meta.others) if (!existingSlugs.includes(slug)) fail(`"others" names "${slug}", which does not exist`);

  // 4. titles and descriptions (a draft may still be empty)
  if (page.meta.ready) {
    for (const language of ['en', 'ar'] as const) {
      if (!page.meta.title[language].trim()) fail(`the ${language} title is empty`);
      if (page.meta.description[language].trim().length < 50) fail(`the ${language} description is under 50 characters`);
    }
  }
  return problems;
}

/** The sitemap must list the home page, the app's two pages and exactly the ready learn pages; robots.txt must name the sitemap. */
function siteProblems(sitemap: string, robots: string, readySlugs: readonly string[]): string[] {
  const problems: string[] = [];
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1] ?? '').sort();
  const wanted = [
    `https://${SITE_HOST}/`,
    `https://${SITE_HOST}/about`,
    `https://${SITE_HOST}/extension`,
    `https://${SITE_HOST}/make-home`,
    ...readySlugs.map((slug) => `https://${SITE_HOST}/learn/${slug}/`),
  ].sort();
  if (listed.join('\n') !== wanted.join('\n')) problems.push(`sitemap.xml lists ${listed.join(', ')} but should list ${wanted.join(', ')}`);
  if (!robots.includes(`Sitemap: https://${SITE_HOST}/sitemap.xml`)) problems.push('robots.txt does not name the sitemap');
  return problems;
}

const sectionsOf = (html: string) => html.match(/<section class="lang"[\s\S]*?<\/section>/g) ?? [];

const good: PageUnderCheck = {
  slug: 'sample',
  meta: {
    title: { en: 'Sample', ar: 'مثال' },
    description: {
      en: 'An English description that is comfortably longer than fifty characters.',
      ar: 'وصف بالعربية أطول من خمسين حرفا بكل سهولة وبلا أي مشكلة في العد.',
    },
    ready: true,
    checked: '2026-12-18',
    outside: ['github.com'],
    others: ['other'],
  },
  en: '<ol class="steps"><li id="one"><p>Open <a href="https://github.com/new">GitHub</a>.</p><pre class="code"><code>git init</code></pre></li><li id="two"><p>Go on, see <a href="#one">step 1</a> and <a href="/learn/other/">the other</a>.</p></li></ol>',
  ar: '<ol class="steps"><li id="one"><p>افتح <a href="https://github.com/new">GitHub</a>.</p><pre class="code"><code>git init</code></pre></li><li id="two"><p>تابع، وانظر <a href="#one">الخطوة 1</a> و<a href="/learn/other/">الدرس الآخر</a>.</p></li></ol>',
};
const slugs = ['sample', 'other'];

describe('every learn page passes its checks, and each check fails on a planted fault', () => {
  it('passes the real pages and the real site files', () => {
    const pages = readLearnPages(learnDir);
    const built = buildLearnPages(learnDir, { readyOnly: false });
    const existing = pages.map((page) => page.slug);
    for (const page of pages) {
      const [en, ar] = sectionsOf(built.find((candidate) => candidate.slug === page.slug)?.html ?? '');
      expect(en && ar, `${page.slug} has two language sections`).toBeTruthy();
      expect(problemsOf({ slug: page.slug, meta: page.meta, en: en ?? '', ar: ar ?? '' }, existing)).toEqual([]);
    }
    const ready = pages.filter((page) => page.meta.ready).map((page) => page.slug);
    expect(siteProblems(read('public/sitemap.xml'), read('public/robots.txt'), ready)).toEqual([]);
  });

  it('keeps the page script and style free of outside addresses', () => {
    for (const file of ['learn/learn.js', 'learn/learn.css', 'learn/template.html']) {
      const text = read(file).replace(/https:\/\/fnx\.tools[^\s"')]*/g, '');
      expect(text, `${file} names an outside address`).not.toMatch(/(https?:)?\/\/[a-z0-9-]+\.[a-z]/i);
    }
  });

  it('accepts a good page', () => {
    expect(problemsOf(good, slugs)).toEqual([]);
  });

  it.each([
    ['a step in one language only', { ar: good.ar.replace('<li id="two">', '<li id="three">') }, 'steps differ'],
    ['a missing step', { ar: good.ar.replace(/<li id="two">[\s\S]*<\/li>/, '') }, 'steps differ'],
    ['a translated code block', { ar: good.ar.replace('git init', 'ابدأ git') }, 'code blocks differ'],
    ['an outside script', { en: `${good.en}<script src="https://cdn.example/x.js"></script>` }, 'from outside'],
    ['an outside image', { ar: `${good.ar}<img src="//cdn.example/x.png">` }, 'from outside'],
    ['an outside style url', { en: `${good.en}<p style="background:url(https://cdn.example/x.png)">x</p>` }, 'style url()'],
    ['an unlisted outside link', { en: good.en.replace('github.com', 'example.com') }, 'does not list'],
    ['a link to a missing page', { en: good.en.replace('/learn/other/', '/learn/ghost/') }, 'does not exist'],
    ['a link to a missing step', { en: good.en.replace('#one', '#ghost') }, 'not on the page'],
    ['an Arabic-Indic digit', { ar: good.ar.replace('الخطوة 1', 'الخطوة ١') }, 'digit'],
    ['a Persian digit', { en: good.en.replace('step 1', 'step ۱') }, 'digit'],
    ['a leftover marker', { en: `${good.en}{{shared:docker}}` }, 'leftover'],
    ['an empty step', { en: good.en.replace(/<li id="two">[\s\S]*?<\/li>/, '<li id="two"> <p></p> </li>') }, 'empty step'],
  ] as [string, Partial<PageUnderCheck>, string][])('fails on %s', (_name, change, expected) => {
    expect(problemsOf({ ...good, ...change }, slugs).join('\n')).toContain(expected);
  });

  it.each([
    ['a missing title', { title: { en: 'Sample', ar: '' } }, 'title is empty'],
    ['a short description', { description: { ...good.meta.description, en: 'Too short.' } }, 'under 50 characters'],
    ['an unknown "others" page', { others: ['ghost'] }, '"others" names "ghost"'],
  ] as [string, Partial<LearnMeta>, string][])('fails on %s', (_name, change, expected) => {
    expect(problemsOf({ ...good, meta: { ...good.meta, ...change } }, slugs).join('\n')).toContain(expected);
  });

  it('fails when the sitemap or robots.txt is wrong', () => {
    const sitemap =
      '<urlset><url><loc>https://fnx.tools/</loc></url><url><loc>https://fnx.tools/about</loc></url><url><loc>https://fnx.tools/extension</loc></url><url><loc>https://fnx.tools/make-home</loc></url></urlset>';
    const robots = 'Sitemap: https://fnx.tools/sitemap.xml';
    expect(siteProblems(sitemap, robots, [])).toEqual([]);
    expect(siteProblems(sitemap, robots, ['sample']).join('\n')).toContain('sitemap.xml lists');
    expect(siteProblems(`${sitemap}<loc>https://fnx.tools/learn/draft/</loc>`, robots, []).join('\n')).toContain('sitemap.xml lists');
    expect(siteProblems(sitemap, 'User-agent: *', []).join('\n')).toContain('robots.txt');
  });
});

describe('what the guides say about the starter and the store', () => {
  const pages = readLearnPages(learnDir);
  const built = buildLearnPages(learnDir, { readyOnly: false });
  const bodyOf = (slug: string) => built.find((page) => page.slug === slug)?.html ?? '';

  it('lists every file the starter holds in the first-widget step that makes the repository', () => {
    const starter = path.resolve(root, '..', '..', 'fnx-home-widget-starter');
    if (!fs.existsSync(starter)) return;
    const held = fs.readdirSync(starter).filter((name) => name !== '.git' && name !== 'node_modules');
    for (const section of sectionsOf(bodyOf('first-widget'))) {
      const step = /<li id="use-template">[\s\S]*?<\/li>/.exec(section)?.[0] ?? '';
      for (const name of held) expect(step, `use-template does not name ${name}`).toContain(name);
    }
  });

  it('never mentions the old store address, a person, a machine path or a working note', () => {
    for (const page of pages) {
      const text = `${bodyOf(page.slug)}\n${read(`learn/${page.slug}/README.md`)}`;
      expect(text, page.slug).not.toMatch(/widgets\.fnx\.tools|Tammam|\/fenix\/|\/home\/|docs\/superpowers/);
    }
  });

  it('has the author ask Fenix for storage through the issue form and never make the list', () => {
    const [en, ar] = sectionsOf(bodyOf('fenix-storage'));
    for (const html of [en ?? '', ar ?? '']) {
      expect(html).toContain('issues/new?template=ask-storage.yml');
      expect(html).not.toContain('id="make-list"');
    }
    expect(en).not.toMatch(/make a list named|ask Fenix for a Space\.<\/strong><\/p><p>[^<]*email address of/);
  });
});
