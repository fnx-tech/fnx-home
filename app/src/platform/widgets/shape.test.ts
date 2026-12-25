import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import builtFileSchema from './built-file.schema.json';
import { DOWNLOAD_LIMIT_BYTES } from './fileKeeper';
import storeFixture from './fixtures/store.json';
import { contentSecurityPolicy, plainHttpsOrigin } from './frameDocument';
import messages from './messages.json';
import rules from './rules.json';
import { isFromWindow, isWithinSettingsLimit, readHostMessage, readStore, readWidgetInfo, readWidgetMessage } from './shape';
import storeSchema from './store.schema.json';
import { FRAME_MESSAGE, SETTINGS_LIMIT_BYTES } from './types';

type Doc = Record<string, unknown>;
const clone = () => structuredClone(storeFixture) as unknown as Doc;
/** The object or list at a path inside a document, to edit in place. */
function at(doc: unknown, ...path: (string | number)[]): Doc {
  let node = doc as Doc;
  for (const key of path) node = node[key] as Doc;
  return node;
}

const RULEBOOK = join(import.meta.dirname, '..', '..', '..', '..', '..', 'fnx-home-widgets', 'rulebook');
const SOURCE = join(RULEBOOK, 'messages.json');
const STORE_SOURCE = join(RULEBOOK, 'store.schema.json');
const RULES_SOURCE = join(RULEBOOK, 'rules.json');
const BUILT_FILE_SOURCE = join(RULEBOOK, 'built-file.schema.json');

describe('the pinned messages file', () => {
  it.skipIf(!existsSync(SOURCE))(
    'is the same as the widgets folder rulebook/messages.json (skipped when ../fnx-home-widgets is absent, as on CI)',
    () => {
      expect(JSON.parse(readFileSync(SOURCE, 'utf8'))).toEqual(messages);
    },
  );

  it('has the message types the code uses', () => {
    const types = Object.fromEntries(messages.messages.map((message) => [message.name, message.type]));
    expect(types).toEqual(FRAME_MESSAGE);
  });
});

describe('the pinned store description', () => {
  it.skipIf(!existsSync(STORE_SOURCE))(
    'is the same as the widgets folder rulebook/store.schema.json (skipped when ../fnx-home-widgets is absent, as on CI)',
    () => {
      expect(JSON.parse(readFileSync(STORE_SOURCE, 'utf8'))).toEqual(storeSchema);
    },
  );
});

describe('the pinned built-file description', () => {
  it.skipIf(!existsSync(BUILT_FILE_SOURCE))(
    'is the same as the widgets folder rulebook/built-file.schema.json (skipped when ../fnx-home-widgets is absent, as on CI)',
    () => {
      expect(JSON.parse(readFileSync(BUILT_FILE_SOURCE, 'utf8'))).toEqual(builtFileSchema);
    },
  );
});

describe('the pinned rules', () => {
  it.skipIf(!existsSync(RULES_SOURCE))(
    'is the same as the widgets folder rulebook/rules.json (skipped when ../fnx-home-widgets is absent, as on CI)',
    () => {
      expect(JSON.parse(readFileSync(RULES_SOURCE, 'utf8'))).toEqual(rules);
    },
  );

  it('sets the download cap to the rulebook raw-file limit', () => {
    expect(DOWNLOAD_LIMIT_BYTES).toBe(rules.limits.rawFileBytes);
  });
});

describe('store.json', () => {
  it('reads a good store.json and drops each bad entry alone', () => {
    const store = readStore(storeFixture);
    expect(store?.widgets.map((widget) => widget.id)).toEqual(['gpa-calculator', 'campus-weather', 'old-timer']);
    expect(store?.widgets[0]?.owner).toBe('fnx-tech');
    expect(store?.widgets[0]?.stable?.version).toBe('1.2.0');
    expect(store?.widgets[0]?.beta.version).toBe('1.3.0');
    expect(store?.widgets[0]?.versions.map((version) => version.version)).toEqual(['1.2.0', '1.3.0']);
    expect(store?.widgets[1]?.stable).toBeNull();
    expect(store?.withdraw).toEqual([
      { id: 'gpa-calculator', version: '1.1.0', reason: 'Wrong rounding' },
      { id: 'retired-widget', reason: 'Author asked to remove it' },
    ]);
    expect(store?.collections).toHaveLength(1);
  });

  const drops: [string, (store: Doc) => void][] = [
    ['no English name', (s) => delete at(s, 'widgets', 1, 'beta', 'name').en],
    ['no Arabic name', (s) => delete at(s, 'widgets', 1, 'beta', 'name').ar],
    ['a fingerprint that is not 64 hex characters', (s) => (at(s, 'widgets', 1, 'beta').sha256 = 'abc')],
    ['an upper-case fingerprint', (s) => (at(s, 'widgets', 1, 'beta').sha256 = 'A'.repeat(64))],
    ['an address that is not https', (s) => (at(s, 'widgets', 1, 'beta', 'outside', 0).address = 'http://api.open-meteo.com')],
    ['an address with a wildcard', (s) => (at(s, 'widgets', 1, 'beta', 'outside', 0).address = 'https://*.open-meteo.com')],
    ['a missing version', (s) => delete at(s, 'widgets', 1, 'beta').version],
    ['a version that is not three numbers', (s) => (at(s, 'widgets', 1, 'beta').version = '1.2')],
    ['no Beta entry', (s) => delete at(s, 'widgets', 1).beta],
    ['a Stable entry that is bad', (s) => (at(s, 'widgets', 1).stable = { version: '0.4.0' })],
    ['no versions listed', (s) => (at(s, 'widgets', 1).versions = [])],
    ['an id with capitals', (s) => (at(s, 'widgets', 1).id = 'Campus')],
    ['no owner', (s) => delete at(s, 'widgets', 1).owner],
    ['an owner that is not a GitHub account name', (s) => (at(s, 'widgets', 1).owner = 'fnx tech/x')],
    ['a reason in English only', (s) => delete at(s, 'widgets', 1, 'beta', 'outside', 0, 'reason').ar],
    ['a reason that is plain text', (s) => (at(s, 'widgets', 1, 'beta', 'outside', 0).reason = 'Reads the forecast')],
    ['no sizes', (s) => (at(s, 'widgets', 1, 'beta').sizes = [])],
  ];
  it.each(drops)('drops only the widget with %s', (_name, spoil) => {
    const raw = clone();
    spoil(raw);
    const store = readStore(raw);
    expect(store?.widgets.map((widget) => widget.id)).toEqual(['gpa-calculator', 'old-timer']);
    expect(store?.collections).toHaveLength(1);
  });

  it('drops a version with a bad fingerprint from the list alone', () => {
    const raw = clone();
    (at(raw, 'widgets', 0, 'versions', 0) as Doc).sha256 = 'abc';
    expect(readStore(raw)?.widgets[0]?.versions.map((version) => version.version)).toEqual(['1.3.0']);
  });

  it('drops a bad withdraw entry and a bad collection alone', () => {
    const raw = clone();
    (raw.withdraw as unknown[]).push({ id: 'x', version: 'one', reason: 'r' }, { id: 'y' }, 'nope');
    (raw.collections as unknown[]).push({ id: 'broken', name: { en: 'Broken' }, widgets: [] });
    const store = readStore(raw);
    expect(store?.withdraw).toHaveLength(2);
    expect(store?.collections.map((collection) => collection.id)).toEqual(['uot-cs']);
  });

  it('ignores an unknown extra field', () => {
    const raw = clone();
    raw.extra = 1;
    at(raw, 'widgets', 0).extra = 2;
    const store = readStore(raw);
    expect(store?.widgets).toHaveLength(3);
    expect(store?.widgets[0]).not.toHaveProperty('extra');
  });

  it('refuses a file that is not a version 1 store', () => {
    expect(readStore(null)).toBeNull();
    expect(readStore([])).toBeNull();
    expect(readStore({ ...clone(), storeVersion: 2 })).toBeNull();
    expect(readStore({ ...clone(), widgets: 'none' })).toBeNull();
  });
});

describe('widget.json', () => {
  const good = () => ({
    id: 'gpa-calculator',
    name: { en: 'GPA calculator', ar: 'حاسبة المعدل' },
    author: 'Fenix',
    sizes: [{ w: 2, h: 2 }],
    outside: [{ address: 'https://example.org', reason: { en: 'Reads rates', ar: 'يقرأ الأسعار' }, when: 'On opening' }],
    storage: 'own',
    version: '1.0.0',
    entry: 'dist/widget.js',
    extra: true,
  });

  it('reads the info file and ignores an unknown field', () => {
    const info = readWidgetInfo(good());
    expect(info?.id).toBe('gpa-calculator');
    expect(info).not.toHaveProperty('extra');
  });

  it('reads "react" as a boolean, and no field as off', () => {
    expect(readWidgetInfo({ ...good(), react: true })?.react).toBe(true);
    expect(readWidgetInfo({ ...good(), react: false })?.react).toBe(false);
    expect(readWidgetInfo(good())?.react).toBeUndefined();
  });

  it.each([['yes'], [1], [null], [[]], [{}]])('refuses "react" set to %j', (value) => {
    expect(readWidgetInfo({ ...good(), react: value })).toBeNull();
  });

  const bad: [string, (info: Doc) => void][] = [
    ['no English name', (i) => delete at(i, 'name').en],
    ['an id with a space', (i) => (i.id = 'a b')],
    ['an id over 40 characters', (i) => (i.id = 'a'.repeat(41))],
    ['four sizes', (i) => (i.sizes = [1, 2, 3, 4].map((w) => ({ w, h: 1 })))],
    ['a size wider than 20', (i) => (i.sizes = [{ w: 21, h: 1 }])],
    [
      'the same size twice',
      (i) =>
        (i.sizes = [
          { w: 1, h: 1 },
          { w: 1, h: 1 },
        ]),
    ],
    ['an address that is not https', (i) => (at(i, 'outside', 0).address = 'http://example.org')],
    ['an address without a reason', (i) => delete at(i, 'outside', 0).reason],
    ['a reason in one language only', (i) => (i.outside = [{ ...at(i, 'outside', 0), reason: { en: 'Reads rates' } }])],
    ['a reason that is plain text', (i) => (at(i, 'outside', 0).reason = 'Reads rates')],
    ['an unknown storage', (i) => (i.storage = 'cloud')],
    ['own storage with no declared address', (i) => (i.outside = [])],
    ['a missing entry', (i) => delete i.entry],
    ['a version with a leading zero', (i) => (i.version = '01.0.0')],
  ];
  it.each(bad)('refuses %s', (_name, spoil) => {
    const raw = good();
    spoil(raw);
    expect(readWidgetInfo(raw)).toBeNull();
  });
});

describe('declared addresses', () => {
  it('refuses a host with a character that could leave the policy value', () => {
    for (const bad of ['https://a"b;c.com', 'https://a;b.com', "https://a'b.com", 'https://a b.com', 'https://a_b.com']) {
      expect(plainHttpsOrigin(bad)).toBeNull();
    }
    expect(contentSecurityPolicy([{ address: 'https://a"b;c.com', reason: { en: 'x', ar: 'x' }, when: 'x' }], 'n'.repeat(16))).toContain(
      "connect-src 'none'",
    );
  });

  it('accepts a host with a port and an Arabic domain in its xn-- form', () => {
    expect(plainHttpsOrigin('https://api.example.org:8443/x')).toBe('https://api.example.org:8443');
    expect(plainHttpsOrigin('https://مثال.موقع')).toBe(`https://${new URL('https://مثال.موقع').hostname}`);
    expect(plainHttpsOrigin('https://xn--mgbh0fb.xn--4gbrim')).toBe('https://xn--mgbh0fb.xn--4gbrim');
  });
});

describe('the frame messages', () => {
  it('accepts "ready" and "save my settings" from a widget', () => {
    expect(readWidgetMessage({ type: 'fnx:ready' })).toEqual({ type: 'fnx:ready' });
    expect(readWidgetMessage({ type: 'fnx:save', settings: { a: 1 } })).toEqual({ type: 'fnx:save', settings: { a: 1 } });
  });

  it.each([
    ['an unknown kind', { type: 'fnx:size', size: '1x1', w: 1, h: 1 }],
    ['a size request', { type: 'fnx:resize', w: 3 }],
    ['an address change', { type: 'fnx:navigate', url: 'https://example.org' }],
    ['a save with an extra field', { type: 'fnx:save', settings: {}, extra: 1 }],
    ['a save without settings', { type: 'fnx:save' }],
    ['a save whose settings are a list', { type: 'fnx:save', settings: [] }],
    ['a ready with an extra field', { type: 'fnx:ready', extra: 1 }],
    ['no type', { settings: {} }],
    ['text', 'fnx:save'],
    ['nothing', null],
  ])('drops %s from a widget', (_name, message) => {
    expect(readWidgetMessage(message)).toBeNull();
  });

  it('accepts the four messages the homepage sends and nothing else', () => {
    const theme = { type: 'fnx:theme', mode: 'dark', variables: { '--fnx-radius': '8px' } };
    expect(readHostMessage({ type: 'fnx:settings', settings: {} })).not.toBeNull();
    expect(readHostMessage({ type: 'fnx:size', size: '2x1', w: 2, h: 1 })).not.toBeNull();
    expect(readHostMessage({ type: 'fnx:language', code: 'ar', direction: 'rtl' })).not.toBeNull();
    expect(readHostMessage(theme)).toEqual(theme);
    expect(readHostMessage({ type: 'fnx:save', settings: {} })).toBeNull();
    expect(readHostMessage({ type: 'fnx:size', size: '2x2', w: 2, h: 1 })).toBeNull();
    expect(readHostMessage({ type: 'fnx:language', code: 'fr', direction: 'ltr' })).toBeNull();
    expect(readHostMessage({ ...theme, variables: { '--other': 'x' } })).toBeNull();
    expect(readHostMessage({ ...theme, extra: 1 })).toBeNull();
  });

  it('knows a message by its window, never by its origin', () => {
    const a = {};
    const b = {};
    expect(isFromWindow(a, a)).toBe(true);
    expect(isFromWindow(b, a)).toBe(false);
    expect(isFromWindow(null, null)).toBe(false);
    expect(isFromWindow(undefined, undefined)).toBe(false);
  });

  it('measures the settings limit in bytes of JSON', () => {
    expect(isWithinSettingsLimit({ text: 'a'.repeat(SETTINGS_LIMIT_BYTES - 20) })).toBe(true);
    expect(isWithinSettingsLimit({ text: 'a'.repeat(SETTINGS_LIMIT_BYTES) })).toBe(false);
    expect(isWithinSettingsLimit({ text: 'ع'.repeat(SETTINGS_LIMIT_BYTES / 2) })).toBe(false);
  });
});
