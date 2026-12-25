// public/first-paint.js and the first-paint rules in index.html: the dark class from the saved mode, and a sky and plates before the app's script.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MODE_SETTINGS, isDarkAt, MODE_STORE_VERSION, type ModeSettings } from '../src/looks/mode/modePreferences';

const read = (name: string) => fs.readFileSync(path.resolve(process.cwd(), name), 'utf8');
const script = read('public/first-paint.js');
const html = read('index.html');

function run({
  saved,
  systemDark = false,
  pathname = '/',
  now = new Date(2026, 0, 1, 12, 0),
}: {
  saved?: unknown;
  systemDark?: boolean;
  pathname?: string;
  now?: Date;
}) {
  const classes = new Set<string>();
  const RealDate = Date;
  const window = {
    matchMedia: () => ({ matches: systemDark }),
    localStorage: { getItem: (key: string) => (key === 'fnx:look.mode' && saved !== undefined ? JSON.stringify(saved) : null) },
    location: { pathname },
  };
  const context = {
    window,
    document: { documentElement: { classList: { add: (name: string) => classes.add(name) } } },
    Date: class extends RealDate {
      constructor() {
        super(now);
      }
    },
  };
  vm.runInNewContext(script, context);
  return classes;
}

const stored = (settings: Partial<ModeSettings>) => ({ v: MODE_STORE_VERSION, t: 0, d: { ...DEFAULT_MODE_SETTINGS, ...settings } });

describe('first-paint.js', () => {
  it('reads the stored mode at the version the app writes', () => {
    expect(script).toContain(`saved.v === ${MODE_STORE_VERSION}`);
  });

  it('follows the computer when nothing is saved', () => {
    expect(run({ systemDark: true }).has('dark')).toBe(true);
    expect(run({ systemDark: false }).has('dark')).toBe(false);
  });

  it('keeps a manual choice whatever the computer says', () => {
    expect(run({ saved: stored({ mode: 'manual', manual: 'dark' }), systemDark: false }).has('dark')).toBe(true);
    expect(run({ saved: stored({ mode: 'manual', manual: 'light' }), systemDark: true }).has('dark')).toBe(false);
  });

  it('decides a schedule the way the app does, across midnight too', () => {
    for (const hour of [3, 12, 19, 23]) {
      for (const [darkAt, lightAt] of [
        ['18:00', '06:00'],
        ['08:00', '17:00'],
      ]) {
        const settings = stored({ mode: 'schedule', darkAt, lightAt });
        const now = new Date(2026, 0, 1, hour, 0);
        expect(run({ saved: settings, now }).has('dark')).toBe(isDarkAt(settings.d, now, false));
      }
    }
  });

  it('survives unreadable storage and marks only the start page', () => {
    expect(run({ saved: 'not an object', systemDark: true }).has('dark')).toBe(true);
    expect(run({ pathname: '/' }).has('first-home')).toBe(true);
    expect(run({ pathname: '/about' }).has('first-home')).toBe(false);
  });
});

describe('index.html first paint', () => {
  it('loads the script from our own site before the app, and paints a light and a dark sky and two plates', () => {
    expect(html).toContain('<script src="/first-paint.js"></script>');
    expect(html.indexOf('/first-paint.js')).toBeLessThan(html.indexOf('/src/main.tsx'));
    expect(html).toMatch(/html\.dark\s*\{\s*background: linear-gradient/);
    expect(html.match(/<i><\/i>/g)).toHaveLength(2);
  });

  it('goes away once the app has drawn its page, and adds no outside address', () => {
    expect(html).toContain('body:has(#root main > *) #first-paint');
    const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
    expect(style).not.toMatch(/url\(|https?:/);
  });
});
