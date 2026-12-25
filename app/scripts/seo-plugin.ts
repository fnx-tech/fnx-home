import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/** The marker in `index.html`, inside `#root`, that the tool list replaces. */
export const TOOL_LIST_MARKER = '<!--seo:tools-->';

export interface ListedTool {
  id: string;
  path: string;
  name: { en: string };
  summary: { en: string };
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (character) => ESCAPES[character] ?? character);

/**
 * The tools as plain links in a list, for search engines and for anyone before the page has loaded. It is visually hidden, so the page
 * never shows it and React replaces it without a flash. Names are English: the file is the page every visitor and crawler gets first.
 */
export function renderToolList(tools: readonly ListedTool[], heading = 'Tools on fnx.tools'): string {
  const sorted = tools.toSorted((a, b) => a.name.en.localeCompare(b.name.en));
  const items = sorted.map(
    (tool) => `<li><a href="${escapeHtml(tool.path)}">${escapeHtml(tool.name.en)}</a>: ${escapeHtml(tool.summary.en)}</li>`,
  );
  const hidden = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  return `<nav aria-label="${escapeHtml(heading)}" style="${hidden}"><h1>fnx.tools</h1><ul>${items.join('')}</ul></nav>`;
}

/** `html` with the marker replaced by the tool list. Fails when the marker is missing, so a build never ships a page without the list. */
export function injectToolList(html: string, tools: readonly ListedTool[]): string {
  if (!html.includes(TOOL_LIST_MARKER)) throw new Error(`index.html has no ${TOOL_LIST_MARKER} inside #root for the tool list.`);
  return html.replace(TOOL_LIST_MARKER, () => renderToolList(tools));
}

/** The tools list file the app reads (`src/platform/tools/tools.fixture.json`, later the published tools.json). */
function readTools(file: string): ListedTool[] {
  const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = (parsed as { tools?: unknown }).tools;
  if (!Array.isArray(list)) throw new Error(`${file} has no "tools" list.`);
  return list as ListedTool[];
}

const slashes = (file: string) => file.replace(/\\/g, '/');

/** True only for the app's own `index.html` (`appIndex`, the one beside `vite.config.ts`); the learn pages, mockups and any other page pass through untouched. */
export function isIndexPage(filename: string | undefined, appIndex: string): boolean {
  return filename !== undefined && slashes(filename) === slashes(appIndex);
}

/** Writes the tool list into the built `index.html` (and the dev page) at build time. Head tags, robots.txt and sitemap.xml are plain files. */
export function seoPlugin(toolsFile: string): Plugin {
  let appIndex = '';
  return {
    name: 'fnx-seo',
    configResolved(config) {
      appIndex = path.join(config.root, 'index.html');
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html, context) => (isIndexPage(context.filename, appIndex) ? injectToolList(html, readTools(toolsFile)) : html),
    },
  };
}
