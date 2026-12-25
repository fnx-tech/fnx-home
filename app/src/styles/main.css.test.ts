import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('main.css', () => {
  it('gives body the Fenix foreground so portalled parts do not inherit black', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8');
    expect(css).toMatch(/@layer base\s*\{[\s\S]*?\n\s*body\s*\{\s*color:\s*rgb\(var\(--foreground\)\);/);
  });
});
