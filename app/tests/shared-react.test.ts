// The shared React file (frame/react-19.3.js): the committed text has the fingerprint in rules.json, is exactly what the build script makes, and works in a window.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import rules from '../src/platform/widgets/rules.json';

const fingerprint = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** The build script runs in its own process: its `new URL(`../../frame/${name}`, import.meta.url)` makes vite's transform glob the whole frame folder, which is outside the test root. */
const builtText = () =>
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      'const { buildSharedReact } = await import(process.env.SCRIPT); process.stdout.write(await buildSharedReact());',
    ],
    {
      cwd: join(import.meta.dirname, '..'),
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, SCRIPT: pathToFileURL(join(import.meta.dirname, '..', 'scripts', 'build-shared-react.mjs')).href },
    },
  );

const committed = readFileSync(join(import.meta.dirname, '..', '..', 'frame', rules.sharedReact.name), 'utf8');

describe('the shared React file', () => {
  it('has the fingerprint in rules.json', () => {
    expect(fingerprint(committed)).toBe(rules.sharedReact.sha256);
  });

  it('is exactly what the build script makes', () => {
    expect(builtText()).toBe(committed);
  }, 60000);

  it('defines React and ReactDOM in a window and renders an element', async () => {
    (window as unknown as { eval: (code: string) => void }).eval(committed);
    const win = window as unknown as {
      React: { version: string; createElement: (type: string, props: null, child: string) => unknown };
      ReactDOM: { createRoot: (node: Element) => { render: (element: unknown) => void } };
    };
    expect(win.React.version.startsWith('19.3')).toBe(true);
    expect(typeof win.ReactDOM.createRoot).toBe('function');
    const host = document.createElement('div');
    document.body.append(host);
    win.ReactDOM.createRoot(host).render(win.React.createElement('p', null, 'hi'));
    await vi.waitFor(() => expect(host.textContent).toBe('hi'));
    host.remove();
  });
});
