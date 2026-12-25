import { describe, expect, it } from 'vitest';
import { listTools, matchTools, toolAddress, usedCategories } from './tools';

describe('the tools list', () => {
  const tools = listTools();

  it('reads every tool with names in both languages', () => {
    expect(tools.length).toBeGreaterThan(0);
    for (const t of tools) expect(t.name.en && t.name.ar).toBeTruthy();
  });

  it('opens each tool at its own path on the tools site', () => {
    const squoosh = (site: string) => listTools(site).find((t) => t.id === 'squoosh')?.path;
    expect(squoosh('https://local.fnx.tools')).toBe('https://local.fnx.tools/squoosh/');
    expect(squoosh('https://192.0.2.1/')).toBe('https://192.0.2.1/squoosh/');
  });

  it('keeps the bare path while the tools site is empty', () => {
    expect(toolAddress('/squoosh/', '')).toBe('/squoosh/');
    expect(listTools('').every((t) => t.path === `/${t.id}/`)).toBe(true);
  });

  it('lists only the categories that have tools, in the homepage order', () => {
    const cats = usedCategories(tools);
    expect(cats).toContain('images');
    expect(cats).not.toContain('privacy');
    expect(cats.indexOf('students')).toBeLessThan(cats.indexOf('images'));
  });

  it('finds tools by name first, then by summary, in either language', () => {
    expect(matchTools(tools, 'pdf')[0]?.id).toBe('bentopdf');
    expect(matchTools(tools, '')).toEqual([]);
    expect(matchTools(tools, 'zzzz')).toEqual([]);
  });
});
