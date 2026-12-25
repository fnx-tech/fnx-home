import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from './createDeviceStore';
import { createMemoryBackend } from './createMemoryBackend';
import { getFileBlob, listFileIds, putFile } from './fileArea';
import { putCopiedFolder } from './folderArea';
import {
  BACKUP_LIMIT,
  exportSnapshot,
  FETCHED_ANSWER_KEYS,
  isRestorableKey,
  NEVER_EXPORTED_KEYS,
  PRIVATE_KEYS,
  readSnapshot,
  restoreSnapshot,
  SNAPSHOT_FORMAT,
  snapshotFileName,
} from './snapshot';

/** `btoa` takes no Arabic letters, so the text goes through its UTF-8 bytes. */
const base64Of = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

// jsdom's Blob does not survive fake-indexeddb's copy; Node's does, as the browser's does.
const blobOf = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;
const fresh = () => createDeviceStore(createMemoryBackend());

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const deleteDatabase = (name: string) =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });

afterEach(async () => {
  vi.unstubAllGlobals();
  await deleteDatabase('fnx-files');
  await deleteDatabase('fnx-folders');
});

describe('the store snapshot', () => {
  it('carries every value and file through a round trip', async () => {
    const source = fresh();
    source.write('language', 'ar', 1);
    source.write('look.mode', { mode: 'dark' }, 2);
    const fileId = await putFile(blobOf('hello', 'text/plain'));

    const exported = await exportSnapshot({ includeFiles: true }, { store: source });
    const target = fresh();
    const read = await readSnapshot(exported.text, { store: target });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.values).toEqual([
      { key: 'language', change: 'added' },
      { key: 'look.mode', change: 'added' },
    ]);
    expect(read.fileCount).toBe(1);

    const stored = await getFileBlob(fileId);
    await deleteDatabase('fnx-files');
    expect(await listFileIds()).toEqual([]);

    const result = await restoreSnapshot(read.snapshot, { store: target });
    expect(result).toMatchObject({ values: 2, files: 1, dropped: [] });
    expect(target.read('language', { version: 1 })).toBe('ar');
    expect(target.read('look.mode', { version: 2 })).toEqual({ mode: 'dark' });
    expect(source.readRaw('look.mode')).toBe(target.readRaw('look.mode'));
    const restored = await getFileBlob(fileId);
    expect(restored?.type).toBe('text/plain');
    expect(restored?.size).toBe(stored?.size);
  });

  it('upgrades an old value on restore, and leaves a key with no rule for its reader', async () => {
    const source = fresh();
    source.write('card.x.options', { size: 1 }, 1);
    source.write('other', 'kept', 1);
    const { snapshot } = await exportSnapshot({}, { store: source });

    const target = fresh();
    const upgrade = vi.fn((old: unknown, from: number) => ({ ...(old as object), from }));
    const result = await restoreSnapshot(snapshot, {
      store: target,
      allowed: () => true,
      rules: { 'card.x.options': { version: 2, upgrade } },
    });
    expect(result.values).toBe(2);
    expect(target.read('card.x.options', { version: 2 })).toEqual({ size: 1, from: 1 });
    // no rule: stored as written under version 1, so a reader at version 2 applies its own upgrade
    expect(target.read('other', { version: 2, upgrade: (old) => `${String(old)}+` })).toBe('kept+');
  });

  it('leaves out a key it cannot bring up to date', async () => {
    const source = fresh();
    source.write('old', 'x', 1);
    const { snapshot } = await exportSnapshot({}, { store: source });
    const target = fresh();
    const result = await restoreSnapshot(snapshot, { store: target, allowed: () => true, rules: { old: { version: 2 } } });
    expect(result.dropped).toEqual(['old']);
    expect(target.readRaw('old')).toBeUndefined();
  });

  it('shows what would change and what is the same', async () => {
    const source = fresh();
    source.write('a', 1, 1);
    source.write('b', 2, 1);
    source.write('c', 3, 1);
    const { text } = await exportSnapshot({}, { store: source });
    const target = fresh();
    target.write('a', 1, 1);
    target.write('b', 9, 1);
    const read = await readSnapshot(text, { store: target });
    expect(read.ok && read.values).toEqual([
      { key: 'a', change: 'same' },
      { key: 'b', change: 'changed' },
      { key: 'c', change: 'added' },
    ]);
  });

  it('refuses a bad file and changes nothing', async () => {
    const target = fresh();
    target.write('keep', 'me', 1);
    const good = JSON.parse((await exportSnapshot({}, { store: target })).text);
    const bad = [
      'not json',
      '[]',
      JSON.stringify({ format: 'other' }),
      JSON.stringify({ ...good, version: 99 }),
      JSON.stringify({ ...good, values: [{ key: '../x', v: 1, t: 1, d: 1 }] }),
      JSON.stringify({ ...good, values: [{ key: 'a', v: 0, t: 1, d: 1 }] }),
      JSON.stringify({ ...good, values: 'x' }),
      JSON.stringify({ ...good, files: [{ id: 'f', type: '', data: '***' }] }),
    ];
    const reasons = await Promise.all(bad.map(async (text) => (await readSnapshot(text, { store: target })).ok));
    expect(reasons.every((ok) => ok === false)).toBe(true);
    expect(await readSnapshot({ text: () => Promise.reject(new Error('x')) })).toEqual({ ok: false, reason: 'unreadable' });
    expect(target.keys()).toEqual(['keep']);
    expect(await listFileIds()).toEqual([]);
  });

  it('leaves private keys out unless asked, and never holds the sign-in token', async () => {
    const source = fresh();
    source.write('language', 'en', 1);
    for (const key of [...PRIVATE_KEYS, ...NEVER_EXPORTED_KEYS]) source.write(key, 'secret', 1);

    const plain = await exportSnapshot({}, { store: source });
    expect(plain.snapshot.values.map((item) => item.key)).toEqual(['language']);
    const withPrivate = await exportSnapshot({ includePrivate: true }, { store: source });
    expect(withPrivate.snapshot.values.map((item) => item.key).sort()).toEqual(['language', ...PRIVATE_KEYS].sort());
    expect(withPrivate.text).not.toContain(NEVER_EXPORTED_KEYS[0]);
    expect(NEVER_EXPORTED_KEYS).toContain('grid.copy-count');

    // a file that holds the token anyway is not restored with it
    const forged = JSON.stringify({
      ...withPrivate.snapshot,
      values: [...withPrivate.snapshot.values, { key: 'backup.token', v: 1, t: 1, d: 'x' }],
    });
    const read = await readSnapshot(forged, { store: fresh() });
    expect(read.ok && read.values.some((item) => item.key === 'backup.token')).toBe(false);
  });

  it('never holds a fetched answer, in an export, a restore or the preview of a file', async () => {
    const source = fresh();
    source.write('language', 'ar', 1);
    for (const key of FETCHED_ANSWER_KEYS) source.write(key, { ip: '203.0.113.7' }, 1);
    const exported = await exportSnapshot({ includeFiles: true, includePrivate: true }, { store: source });
    expect(exported.text).not.toContain('203.0.113.7');
    for (const key of FETCHED_ANSWER_KEYS) expect(exported.text).not.toContain(key);

    const forged = JSON.stringify({
      ...exported.snapshot,
      values: [...exported.snapshot.values, ...FETCHED_ANSWER_KEYS.map((key) => ({ key, v: 1, t: 1, d: { ip: '203.0.113.7' } }))],
    });
    const target = fresh();
    const read = await readSnapshot(forged, { store: target });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.values.map((value) => value.key)).toEqual(['language']);
    await restoreSnapshot(read.snapshot, { store: target });
    for (const key of FETCHED_ANSWER_KEYS) expect(target.readRaw(key)).toBeUndefined();
  });

  it('never holds the visitor number, in an export or from an imported file', async () => {
    const source = fresh();
    source.write('privacy.visitor', '0123456789abcdef', 1);
    source.write('privacy.extension', true, 1);
    const all = await exportSnapshot({ includePrivate: true, includeFiles: true }, { store: source });
    expect(all.text).not.toContain('0123456789abcdef');
    expect(all.snapshot.values).toEqual([]);

    const forged = JSON.stringify({ ...all.snapshot, values: [{ key: 'privacy.visitor', v: 1, t: 1, d: 'ffffffffffffffff' }] });
    const read = await readSnapshot(forged, { store: fresh() });
    expect(read.ok && read.values).toEqual([]);
  });

  it('leaves the files out unless asked, and carries copied folders with them', async () => {
    const id = await putFile(blobOf('x'));
    await putCopiedFolder('folder-1', 'pics', [id]);
    const source = fresh();
    const without = await exportSnapshot({}, { store: source });
    expect(without.snapshot.files).toEqual([]);
    expect(without.snapshot.folders).toEqual([]);
    const withFiles = await exportSnapshot({ includeFiles: true }, { store: source });
    expect(withFiles.snapshot.folders).toEqual([{ id: 'folder-1', name: 'pics', fileIds: [id] }]);
    expect(withFiles.snapshot.files.map((file) => file.id)).toEqual([id]);
    expect(withFiles.snapshot.rememberedFolders).toEqual([]);
  });

  it('reports the size and warns over the limit', async () => {
    const source = fresh();
    source.write('small', 'x', 1);
    const small = await exportSnapshot({}, { store: source });
    expect(small.bytes).toBe(new TextEncoder().encode(small.text).length);
    expect(small.overLimit).toBe(false);
    source.write('big', 'x'.repeat(BACKUP_LIMIT), 1);
    expect((await exportSnapshot({}, { store: source })).overLimit).toBe(true);
  });

  it('restores only keys the app owns, and never the kept store files', async () => {
    const source = fresh();
    source.write('language', 'ar', 1);
    source.write('card.store-widget-2.options', { from: 'link', fileId: 'mine' }, 1);
    source.write('look.background', { kind: 'static' }, 1);
    source.write('grid.homes', { a: 1 }, 1);
    source.write('tools.favorites', ['x'], 1);
    source.write('widgets.files', { 'evil@1.0.0': 'f1' }, 1);
    source.write('widgets.store', { entries: [] }, 1);
    source.write('stranger.key', 'x', 1);
    const { snapshot } = await exportSnapshot({}, { store: source });

    const target = fresh();
    const result = await restoreSnapshot(snapshot, { store: target });
    expect(result.refused).toEqual(['stranger.key', 'widgets.store']);
    expect(target.keys().sort()).toEqual(
      ['card.store-widget-2.options', 'grid.homes', 'language', 'look.background', 'tools.favorites'].sort(),
    );
    expect(isRestorableKey('widgets.files')).toBe(false);
    expect(isRestorableKey('card.embed.options')).toBe(true);
    expect(isRestorableKey('card..options')).toBe(false);
  });

  it('does not let a file overwrite a kept store file', async () => {
    const target = fresh();
    const id = await putFile(blobOf('real', 'text/javascript'));
    target.write('widgets.files', { 'w@1.0.0': id }, 1);
    const { snapshot } = await exportSnapshot({}, { store: fresh() });
    const forged = { ...snapshot, files: [{ id, type: 'text/javascript', data: btoa('evil') }] };
    const result = await restoreSnapshot(forged, { store: target });
    expect(result.files).toBe(0);
    expect(await (await getFileBlob(id))?.text()).toBe('real');
  });

  it('leaves a file already on the device as it is, and still restores the files it lacks', async () => {
    const target = fresh();
    const mine = await putFile(blobOf('mine', 'image/png'));
    const { snapshot } = await exportSnapshot({}, { store: fresh() });
    const backup = {
      ...snapshot,
      files: [
        { id: mine, type: 'image/png', data: btoa('other') },
        { id: 'a-new-id', type: 'image/png', data: btoa('new') },
      ],
    };
    const result = await restoreSnapshot(backup, { store: target });
    expect(result.files).toBe(1);
    expect(await (await getFileBlob(mine))?.text()).toBe('mine');
    expect(await (await getFileBlob('a-new-id'))?.text()).toBe('new');
  });

  it("clears a store widget file address that is not the store's own, and keeps a store widget copy otherwise", async () => {
    const own = { from: 'store', id: 'w', version: '1.0.0', file: 'w/1.0.0.js', sha256: 'a'.repeat(64), fileId: 'x', settings: { n: 1 } };
    const evil = { ...own, file: 'https://evil.example/x.js' };
    const other = { ...own, file: 'v/1.0.0.js' };
    const source = fresh();
    source.write('card.store-widget.options', own, 1);
    source.write('card.store-widget-2.options', evil, 1);
    source.write('card.store-widget-3.options', other, 1);
    const { snapshot } = await exportSnapshot({}, { store: source });
    const target = fresh();
    await restoreSnapshot(snapshot, { store: target });
    expect(target.read('card.store-widget.options', { version: 1 })).toEqual({ ...own, fileId: '' });
    const blank = { ...own, file: '', sha256: '', fileId: '' };
    expect(target.read('card.store-widget-2.options', { version: 1 })).toEqual(blank);
    expect(target.read('card.store-widget-3.options', { version: 1 })).toEqual(blank);
  });

  it("rebuilds a private widget's info from its restored file, never from the settings file, and clears a card whose file cannot be read", async () => {
    const real = {
      id: 'w',
      name: { en: 'Real', ar: 'حقيقي' },
      author: 'Me',
      sizes: [{ w: 2, h: 2 }],
      outside: [],
      storage: 'none',
      version: '1.0.0',
      entry: 'w.js',
    };
    const code = `/*! fnx-widget ${JSON.stringify({ ...real, words: { en: {}, ar: {} } })} */\nrun();`;
    const forged = {
      name: { en: 'Fake', ar: 'مزيف' },
      author: 'Evil',
      sizes: [],
      outside: [{ address: 'https://evil.example', reason: { en: 'r', ar: 'س' }, when: 'w' }],
    };
    const source = fresh();
    source.write('card.store-widget-2.options', { from: 'file', id: 'w', fileId: 'w-file', info: forged }, 1);
    source.write('card.store-widget-3.options', { from: 'link', id: 'w', fileId: 'no-such-file', info: forged }, 1);
    source.write('card.store-widget-4.options', { from: 'file', id: 'w', fileId: 'plain-file', info: forged }, 1);
    const { snapshot } = await exportSnapshot({}, { store: source });
    const withFiles = {
      ...snapshot,
      files: [
        { id: 'w-file', type: 'text/javascript', data: base64Of(code) },
        { id: 'plain-file', type: 'text/javascript', data: btoa('run();') },
      ],
    };
    const target = fresh();
    await restoreSnapshot(withFiles, { store: target });
    const read = (key: string) => target.read(key, { version: 1 }) as Record<string, unknown>;
    expect(read('card.store-widget-2.options')).toMatchObject({
      fileId: 'w-file',
      info: { name: real.name, author: 'Me', sizes: real.sizes, outside: [] },
    });
    expect(read('card.store-widget-3.options')).toMatchObject({ fileId: '', info: null });
    expect(read('card.store-widget-4.options')).toMatchObject({ fileId: '', info: null });
  });

  it('names the file by the date', () => {
    expect(snapshotFileName(new Date('2026-10-22T10:00:00Z'))).toBe('fnx-settings-2026-10-22.json');
    expect(SNAPSHOT_FORMAT).toBe('fnx-settings');
  });
});
