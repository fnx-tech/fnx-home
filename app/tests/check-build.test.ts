// scripts/check-build.mjs run on small built folders: one whose page draws, and one for each way a page can fail while drawing.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const SCRIPT = join(import.meta.dirname, '..', 'scripts', 'check-build.mjs');
const made: string[] = [];
afterAll(() => {
  for (const folder of made) rmSync(folder, { recursive: true, force: true });
});

function build(entry: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'fnx-check-build-'));
  made.push(folder);
  mkdirSync(join(folder, 'assets'));
  writeFileSync(
    join(folder, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/entry.js"></script></body></html>',
  );
  writeFileSync(join(folder, 'assets', 'entry.js'), entry);
  return folder;
}

const check = (folder: string) =>
  spawnSync(process.execPath, [SCRIPT, folder], { encoding: 'utf8', env: { ...process.env, FNX_DRAW_LIMIT_MS: '1500' } });

describe('the build check', () => {
  it('passes a page that draws', () => {
    const run = check(build("setTimeout(() => { document.getElementById('root').textContent = 'drawn'; }, 20);"));
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('The page draws');
  });

  it('fails a page that throws while drawing', () => {
    const run = check(
      build("setTimeout(() => { document.getElementById('root').textContent = 'half'; throw new Error('draw failed'); }, 20);"),
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('draw failed');
  });

  it('fails a page whose drawing rejects a promise', () => {
    const run = check(
      build("setTimeout(() => { document.getElementById('root').textContent = 'half'; Promise.reject(new Error('late failure')); }, 20);"),
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('late failure');
  });

  it('fails a page that reports an error on the window, as a browser does for an uncaught error', () => {
    const run = check(
      build(
        "document.getElementById('root').textContent = 'x'; window.dispatchEvent(new ErrorEvent('error', { error: new Error('reported') }));",
      ),
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('reported');
  });

  it('fails a page that draws nothing', () => {
    const run = check(build('globalThis.idle = 1;'));
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('drew nothing');
  });
});
