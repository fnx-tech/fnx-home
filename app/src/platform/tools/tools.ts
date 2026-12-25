// The tools list: what fnx-tools publishes as tools.json (name and summary in en/ar, category, path).
// For now it is a fixture copied from fnx-tools' dist/tools.json; the live list comes once the tools site address is
// settled with hosting. Cards read tools only through this client (FT-C4).
import type { Language } from '../language/languages';
import { TOOLS_SITE } from './config';
import fixture from './tools.fixture.json';

export type ToolCategory =
  | 'students'
  | 'documents'
  | 'images'
  | 'developers'
  | 'security'
  | 'diagrams'
  | 'everyday'
  | 'device-tests'
  | 'privacy';

export interface Tool {
  id: string;
  /** The address the tool opens at: the tools site plus the tool's own path. */
  path: string;
  /** English and Arabic are always there; another language's text may be missing and then shows in English. */
  name: { en: string; ar: string } & Partial<Record<Language, string>>;
  summary: { en: string; ar: string } & Partial<Record<Language, string>>;
  category: ToolCategory;
  /** The tool's own icon, a file of ours under /tool-icons/ (`npm run sync:tool-icons`); missing for a tool with none. */
  icon?: string;
}

/** Every category, in the order the homepage shows them (the order of fnx-tools' schema). */
export const TOOL_CATEGORIES: readonly ToolCategory[] = [
  'students',
  'documents',
  'images',
  'developers',
  'security',
  'diagrams',
  'everyday',
  'device-tests',
  'privacy',
];

/** A tool's address: its path in the list (`/squoosh/`) on the tools site. An empty site leaves the bare path. */
export function toolAddress(path: string, site: string = TOOLS_SITE): string {
  return `${site.replace(/\/+$/, '')}${path}`;
}

/** The tools list, sorted by English name, each with the address it opens at. */
export function listTools(site: string = TOOLS_SITE): Tool[] {
  return (fixture.tools as Tool[])
    .map((tool) => ({ ...tool, path: toolAddress(tool.path, site) }))
    .toSorted((a, b) => a.name.en.localeCompare(b.name.en));
}

/** The categories that have at least one tool, in TOOL_CATEGORIES order. */
export function usedCategories(tools: readonly Tool[]): ToolCategory[] {
  return TOOL_CATEGORIES.filter((c) => tools.some((t) => t.category === c));
}

/** Tools whose name or summary (in either language) contains every word typed; name matches first. */
export function matchTools(tools: readonly Tool[], query: string): Tool[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const byName = tools.filter((t) => has(`${t.name.en} ${t.name.ar}`));
  const bySummary = tools.filter((t) => !byName.includes(t) && has(`${t.summary.en} ${t.summary.ar}`));
  return [...byName, ...bySummary];
}
