import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export const LANGUAGES = ['en', 'ar'] as const;
export type LearnLanguage = (typeof LANGUAGES)[number];
export type Words = Record<LearnLanguage, string>;

/**
 * What `meta.json` holds. `others` lists the slugs shown under "other tutorials"; `outside` the outside hosts the page mentions;
 * `route` the alt text of the page's `route.svg`, and is there exactly when that drawing is.
 */
export interface LearnMeta {
  title: Words;
  description: Words;
  ready: boolean;
  checked: string;
  outside: string[];
  others: string[];
  route?: Words;
}

/** A drawing's size in CSS pixels, read from its `viewBox`, so the page keeps its room before it loads. */
export interface LearnArt {
  width: number;
  height: number;
}

export interface LearnPage {
  slug: string;
  meta: LearnMeta;
  bodies: Words;
  /** `route.svg` beside the page, the drawing of how the data travels; undefined when the page has none. */
  route?: LearnArt;
}

/** Shared steps by name, then language. */
export type SharedSteps = Record<string, Partial<Record<LearnLanguage, string>>>;

export interface BuiltLearnPage {
  slug: string;
  ready: boolean;
  html: string;
}

const OTHERS_HEADING: Words = { en: 'Other tutorials', ar: 'دروس أخرى' };

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ESCAPES[character] ?? character);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function words(slug: string, field: string, value: unknown): Words {
  if (!isRecord(value) || typeof value.en !== 'string' || typeof value.ar !== 'string') {
    throw new Error(`learn/${slug}/meta.json: "${field}" needs an "en" and an "ar" text.`);
  }
  return { en: value.en, ar: value.ar };
}

function strings(slug: string, field: string, value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`learn/${slug}/meta.json: "${field}" needs a list of texts.`);
  }
  return value as string[];
}

/** Checks one `meta.json`. A page that is not ready may still have empty texts; a ready one may not. */
export function parseMeta(slug: string, raw: unknown): LearnMeta {
  if (!isRecord(raw)) throw new Error(`learn/${slug}/meta.json: the file must hold one object.`);
  if (typeof raw.ready !== 'boolean') throw new Error(`learn/${slug}/meta.json: "ready" must be true or false.`);
  if (typeof raw.checked !== 'string') throw new Error(`learn/${slug}/meta.json: "checked" needs a date text.`);
  const meta: LearnMeta = {
    title: words(slug, 'title', raw.title),
    description: words(slug, 'description', raw.description),
    ready: raw.ready,
    checked: raw.checked,
    outside: strings(slug, 'outside', raw.outside),
    others: strings(slug, 'others', raw.others),
  };
  if (raw.route !== undefined) meta.route = words(slug, 'route', raw.route);
  if (meta.ready) {
    for (const language of LANGUAGES) {
      if (!meta.title[language].trim()) throw new Error(`learn/${slug}: a ready page needs its ${language} title.`);
      if (!meta.description[language].trim()) throw new Error(`learn/${slug}: a ready page needs its ${language} description.`);
    }
    if (!meta.checked.trim()) throw new Error(`learn/${slug}: a ready page needs the date its steps were last checked.`);
  }
  return meta;
}

/** The size of a drawing from its `viewBox`; a drawing without one fails, because the page could not reserve its room. */
export function artSize(file: string, svg: string): LearnArt {
  const box = /<svg\b[^>]*\bviewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  const width = Number(box?.[1]);
  const height = Number(box?.[2]);
  if (!box || !(width > 0) || !(height > 0)) throw new Error(`${file}: the drawing needs a viewBox with its width and height.`);
  return { width, height };
}

/** Every page folder under `learnDir` (folders starting with "_" hold shared steps and are skipped), in slug order. */
export function readLearnPages(learnDir: string): LearnPage[] {
  const slugs = fs
    .readdirSync(learnDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();
  return slugs.map((slug) => {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`learn/${slug}: a page folder is named with a-z, 0-9 and "-" only.`);
    const read = (file: string) => {
      const full = path.join(learnDir, slug, file);
      if (!fs.existsSync(full)) throw new Error(`learn/${slug}: ${file} is missing.`);
      return fs.readFileSync(full, 'utf8');
    };
    let raw: unknown;
    try {
      raw = JSON.parse(read('meta.json'));
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error(`learn/${slug}/meta.json: not valid JSON (${error.message}).`);
      throw error;
    }
    const meta = parseMeta(slug, raw);
    const routeFile = path.join(learnDir, slug, 'route.svg');
    const hasRoute = fs.existsSync(routeFile);
    if (hasRoute && !meta.route)
      throw new Error(`learn/${slug}: route.svg needs its alt text, "route" in meta.json with an "en" and an "ar" text.`);
    if (!hasRoute && meta.route) throw new Error(`learn/${slug}/meta.json: "route" gives alt text, but there is no route.svg.`);
    const page: LearnPage = { slug, meta, bodies: { en: read('en.html'), ar: read('ar.html') } };
    if (hasRoute) page.route = artSize(`learn/${slug}/route.svg`, fs.readFileSync(routeFile, 'utf8'));
    return page;
  });
}

/** The shared steps: `_shared/<name>.<code>.html`. */
export function readSharedSteps(learnDir: string): SharedSteps {
  const folder = path.join(learnDir, '_shared');
  const shared: SharedSteps = {};
  if (!fs.existsSync(folder)) return shared;
  for (const file of fs.readdirSync(folder)) {
    const match = /^([a-z0-9-]+)\.(en|ar)\.html$/.exec(file);
    if (!match) continue;
    const [, name, language] = match as unknown as [string, string, LearnLanguage];
    shared[name] = { ...shared[name], [language]: fs.readFileSync(path.join(folder, file), 'utf8') };
  }
  return shared;
}

/** `{{shared:name}}` in a page body is replaced by the shared step of the same language. An unknown name fails. */
function insertShared(slug: string, language: LearnLanguage, body: string, shared: SharedSteps): string {
  return body.replace(/\{\{shared:([a-z0-9-]+)\}\}/g, (_marker, name: string) => {
    const step = shared[name]?.[language];
    if (step === undefined)
      throw new Error(`learn/${slug}/${language}.html: unknown shared step "${name}" (no _shared/${name}.${language}.html).`);
    return step;
  });
}

function othersBlock(page: LearnPage, language: LearnLanguage, pages: readonly LearnPage[]): string {
  if (page.meta.others.length === 0) return '';
  const items = page.meta.others.map((slug) => {
    const other = pages.find((candidate) => candidate.slug === slug);
    if (!other) throw new Error(`learn/${page.slug}/meta.json: "others" names "${slug}", which is not a page.`);
    if (page.meta.ready && !other.meta.ready) {
      throw new Error(`learn/${page.slug}/meta.json: "others" names "${slug}", which is not ready, so the link would be dead.`);
    }
    // the drawing repeats the link's own words, so readers skip it
    const art = other.route
      ? `<img class="others-art" src="/learn/${slug}/route.svg" alt="" width="${other.route.width}" height="${other.route.height}" loading="lazy" decoding="async" />`
      : '';
    return `<li><a href="/learn/${slug}/">${art}<span>${escapeHtml(other.meta.title[language])}</span></a></li>`;
  });
  return `<nav class="others" aria-label="${escapeHtml(OTHERS_HEADING[language])}"><h2>${OTHERS_HEADING[language]}</h2><ul>${items.join('')}</ul></nav>`;
}

/** The page's drawing of how the data travels, with its alt text in `language`; empty when the page has none. */
function routeArt(page: LearnPage, language: LearnLanguage): string {
  if (!page.route || !page.meta.route) return '';
  const alt = escapeHtml(page.meta.route[language]);
  return `<img class="route" src="/learn/${page.slug}/route.svg" alt="${alt}" width="${page.route.width}" height="${page.route.height}" />`;
}

/** One page: the template with its placeholders filled. A placeholder the page cannot fill fails the build. */
export function renderLearnPage(page: LearnPage, pages: readonly LearnPage[], template: string, shared: SharedSteps): string {
  const values: Record<string, string> = { slug: page.slug, checked: escapeHtml(page.meta.checked) };
  for (const language of LANGUAGES) {
    values[`title.${language}`] = escapeHtml(page.meta.title[language]);
    values[`description.${language}`] = escapeHtml(page.meta.description[language]);
    values[`body.${language}`] = insertShared(page.slug, language, page.bodies[language], shared);
    values[`others.${language}`] = othersBlock(page, language, pages);
    values[`route.${language}`] = routeArt(page, language);
  }
  return template.replace(/\{\{([a-z]+(?:\.[a-z]+)?)\}\}/g, (marker, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`learn/template.html: unknown placeholder ${marker}.`);
    return value;
  });
}

/** Every page as finished HTML. `readyOnly` leaves out the drafts (the production build). */
export function buildLearnPages(learnDir: string, { readyOnly }: { readyOnly: boolean }): BuiltLearnPage[] {
  const templateFile = path.join(learnDir, 'template.html');
  if (!fs.existsSync(templateFile)) throw new Error('learn/template.html is missing.');
  const template = fs.readFileSync(templateFile, 'utf8');
  const pages = readLearnPages(learnDir);
  const shared = readSharedSteps(learnDir);
  return pages
    .filter((page) => page.meta.ready || !readyOnly)
    .map((page) => ({ slug: page.slug, ready: page.meta.ready, html: renderLearnPage(page, pages, template, shared) }));
}

const LEARN_FILE = /(?:^|[\\/])learn[\\/](?:learn\.(?:js|css)|(?:[\w-]+[\\/])*[\w-]+\.(?:svg|webp|png|jpg|avif))$/;

/** True for the page's own script and style and for every picture under `learn/`; `source` is absolute or relative to the app folder. */
export function isLearnFile(source: string | null | undefined): boolean {
  return Boolean(source && LEARN_FILE.test(source));
}

/** The page's own script, style and pictures are written under `learn/`, so the saved copy leaves them out with the pages (FT-D3). */
export function learnOutputName(source: string | null | undefined, fallback: string): string {
  return isLearnFile(source) ? 'learn/[name]-[hash][extname]' : fallback;
}

interface LearnPluginOptions {
  /** The app folder, beside `index.html`. */
  root: string;
  /** `<root>/learn`. */
  learnDir: string;
}

/**
 * Writes `learn/<slug>/index.html` for every ready page in the build, and serves every page at `/learn/<slug>/` in `npm run dev`.
 * Each built page is a virtual HTML entry at its own path under the root, so Vite hashes the page's style and script.
 */
export function learnPlugin({ root, learnDir }: LearnPluginOptions): Plugin {
  const entries = new Map<string, string>();
  const pagePath = (slug: string) => path.join(root, 'learn', slug, 'index.html').replace(/\\/g, '/');
  const normal = (id: string) => id.replace(/\\/g, '/');

  return {
    name: 'fnx-learn',
    enforce: 'pre',
    config(_config, { command }) {
      const output = {
        entryFileNames: (chunk: { facadeModuleId?: string | null }) => learnOutputName(chunk.facadeModuleId, 'assets/[name]-[hash].js'),
        assetFileNames: (asset: { originalFileNames?: string[] }) =>
          learnOutputName(asset.originalFileNames?.find(isLearnFile), 'assets/[name]-[hash][extname]'),
      };
      if (command !== 'build') return undefined;
      const input: Record<string, string> = { index: path.join(root, 'index.html') };
      for (const page of buildLearnPages(learnDir, { readyOnly: true })) {
        entries.set(pagePath(page.slug), page.html);
        input[`learn-${page.slug}`] = pagePath(page.slug);
      }
      // A picture small enough to inline would be copied into both language sections and into every page that shows it.
      const assetsInlineLimit = (file: string) => (isLearnFile(file) ? false : undefined);
      return { build: { rolldownOptions: { input, output }, assetsInlineLimit } };
    },
    resolveId(id) {
      return entries.has(normal(id)) ? normal(id) : null;
    },
    load(id) {
      return entries.get(normal(id)) ?? null;
    },
    configureServer(server) {
      server.watcher.add(learnDir);
      server.watcher.on('change', (file) => {
        if (normal(file).startsWith(`${normal(learnDir)}/`)) server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use(async (request, response, next) => {
        const asked = /^\/learn\/([a-z0-9-]+)(\/(?:index\.html)?)?(\?.*)?$/.exec(request.url ?? '');
        const slug = asked?.[1];
        if (!asked || !slug) return next();
        try {
          const page = buildLearnPages(learnDir, { readyOnly: false }).find((candidate) => candidate.slug === slug);
          if (!page) return next();
          if (asked[2] === undefined) {
            // the page's own links and its script are relative to the slash form
            response.statusCode = 302;
            response.setHeader('Location', `/learn/${slug}/${asked[3] ?? ''}`);
            response.end();
            return;
          }
          const html = await server.transformIndexHtml(request.url ?? '', page.html, request.originalUrl);
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(html);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
