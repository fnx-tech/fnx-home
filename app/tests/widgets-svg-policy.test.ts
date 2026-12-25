// An .svg served from /widgets/ (frame/.htaccess) carries a policy that runs no script.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const htaccess = readFileSync(join(import.meta.dirname, '..', '..', 'frame', '.htaccess'), 'utf8');

describe('/widgets/ svg policy', () => {
  const block = htaccess.match(/<FilesMatch "\\\.svg\$">([\s\S]*?)<\/FilesMatch>/)?.[1] ?? '';

  it('sets a policy on every .svg', () => {
    expect(block).toContain('Header always set Content-Security-Policy');
  });

  it('allows no script and sandboxes the document', () => {
    const policy = block.match(/Content-Security-Policy "(.*)"/)?.[1] ?? '';
    const parts = policy.split(';').map((part) => part.trim());
    expect(parts).toContain("default-src 'none'");
    expect(parts).toContain('sandbox');
    expect(parts.some((part) => part.startsWith('script-src'))).toBe(false);
    expect(policy).not.toContain('unsafe-eval');
  });

  it('sits inside the headers module block', () => {
    const module = htaccess.slice(htaccess.indexOf('<IfModule mod_headers.c>'));
    expect(module).toContain('<FilesMatch "\\.svg$">');
  });
});
