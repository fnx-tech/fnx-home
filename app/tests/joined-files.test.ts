import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconFileName, iconsImportedBy, joinedFiles } from '../scripts/joined-files';

describe('joined files', () => {
  it('names an icon file the way lucide does', () => {
    expect(['Link2Icon', 'ChevronDown', 'LucideX', 'ArrowDownAZ'].map(iconFileName)).toEqual([
      'link-2',
      'chevron-down',
      'x',
      'arrow-down-az',
    ]);
  });

  it('reads the icons a file imports, renamed ones included', () => {
    expect(iconsImportedBy("import { Check, X as Close, type LucideIcon } from 'lucide-react';")).toContain('x');
  });

  it('keeps the app own modules out of every group, so index.html keeps its script', () => {
    const { groups } = joinedFiles([]);
    expect(groups.some((group) => group.test('/work/app/src/main.tsx') || group.test('/work/app/index.html'))).toBe(false);
  });

  it('leaves an icon nobody imports in a file of its own', () => {
    const icon = '/work/node_modules/lucide-react/dist/esm/icons/zap.js';
    expect(joinedFiles([]).groups.some((group) => group.test(icon))).toBe(false);
  });

  it('keeps the chart library, and nothing the first page or a style needs, in the chart file', () => {
    const chart = joinedFiles([]).groups.find((group) => group.name === 'chart');
    const modules = join(import.meta.dirname, '..', 'node_modules');
    const fenix = (...path: string[]) => {
      const file = join('@fenix/ui', 'dist', ...path);
      expect(existsSync(join(modules, file)), file).toBe(true);
      return file;
    };
    const inChart = (file: string) => chart?.test(`/work/node_modules/${file}`);
    expect(['recharts/es6/index.js', 'd3-time-format/src/locale.js', fenix('chart.js')].every(inChart)).toBe(true);
    expect(['use-sync-external-store/shim/index.js', fenix('look', 'style-vintage-soft.js'), 'react/index.js'].some(inChart)).toBe(false);
  });
});
