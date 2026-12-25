import { describe, expect, it } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { BACKUP_LIMIT, exportSnapshot, readSnapshot } from '../store/snapshot';
import { createBackupApi, SESSION_KEY, SESSION_VERSION } from './backup';
import { createServerClient } from './client';
import { codeSentFixture, sessionFixture, snapshotListFixture, snapshotSavedFixture } from './fixtures/backup';
import { okFixture } from './fixtures/usage';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface Call {
  method: string;
  path: string;
  auth: string | null;
  body: unknown;
}

function setup(answer: (call: Call) => Response = () => json(okFixture), now = () => Date.parse('2026-10-22T10:00:00Z')) {
  const calls: Call[] = [];
  const store = createDeviceStore(createMemoryBackend());
  const fetcher: typeof fetch = async (url, init) => {
    const call: Call = {
      method: init?.method ?? 'GET',
      path: new URL(String(url)).pathname,
      auth: new Headers(init?.headers).get('Authorization'),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return answer(call);
  };
  const client = createServerClient({ base: 'https://server.test/api', fetcher, store });
  return { calls, store, api: createBackupApi({ client, store, now }) };
}

const signedIn = (store: ReturnType<typeof setup>['store']) =>
  store.write(SESSION_KEY, { token: 'tok', expiresAt: '2026-11-22T10:00:00Z' }, SESSION_VERSION);

describe('the cloud backup calls', () => {
  it('signs in with an emailed code and keeps the token on the device', async () => {
    const { api, calls, store } = setup(({ path }) => json(path.endsWith('/code') ? codeSentFixture : sessionFixture));
    expect(api.session()).toBeUndefined();
    expect(await api.requestCode('a@b.co')).toEqual({ ok: true, data: { expiresInSeconds: 600 } });
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/backup/code', auth: null, body: { email: 'a@b.co' } });

    const result = await api.signIn('a@b.co', '123456');
    expect(result).toEqual({ ok: true, data: { usedBytes: sessionFixture.usedBytes, quotaBytes: sessionFixture.quotaBytes } });
    expect(calls[1]?.body).toEqual({ email: 'a@b.co', code: '123456' });
    expect(api.session()?.token).toBe(sessionFixture.token);
    expect(store.keys()).toContain(SESSION_KEY);
  });

  it('keeps no session after a wrong code', async () => {
    const { api } = setup(() => json({ version: 1, error: 'wrong-code' }, 401));
    const result = await api.signIn('a@b.co', '000000');
    expect(result).toMatchObject({ ok: false, failure: 'status', status: 401 });
    expect(api.session()).toBeUndefined();
  });

  it('is signed out when there is no session or it has ended, without a request', async () => {
    const { api, calls, store } = setup();
    expect(await api.list()).toEqual({ ok: false, failure: 'signed-out' });
    store.write(SESSION_KEY, { token: 'old', expiresAt: '2026-10-01T00:00:00Z' }, SESSION_VERSION);
    expect(api.session()).toBeUndefined();
    expect(await api.remove('snap-1')).toEqual({ ok: false, failure: 'signed-out' });
    expect(calls).toEqual([]);
    expect(store.keys()).not.toContain(SESSION_KEY);
  });

  it('forgets the session when the server answers 401', async () => {
    const { api, store } = setup(() => json({ version: 1, error: 'old-token' }, 401));
    signedIn(store);
    expect(await api.list()).toMatchObject({ ok: false, failure: 'signed-out' });
    expect(api.session()).toBeUndefined();
  });

  it('lists, downloads and removes with the token', async () => {
    const { api, calls, store } = setup(({ method, path }) => {
      if (method === 'DELETE') return json(okFixture);
      return json(path.endsWith('/snapshots') ? snapshotListFixture : { version: 1, snapshot: { format: 'fnx-settings' } });
    });
    signedIn(store);
    expect((await api.list()).ok).toBe(true);
    expect(await api.download('snap-1')).toMatchObject({ ok: true, data: { snapshot: { format: 'fnx-settings' } } });
    expect((await api.remove('snap-1')).ok).toBe(true);
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      'GET /api/backup/snapshots',
      'GET /api/backup/snapshots/snap-1',
      'DELETE /api/backup/snapshots/snap-1',
    ]);
    expect(calls.every((call) => call.auth === 'Bearer tok')).toBe(true);
  });

  it('uploads within the limit, and refuses a snapshot over it or over the room left without a request', async () => {
    const { api, calls, store } = setup(() => json(snapshotSavedFixture));
    signedIn(store);
    const made = await exportSnapshot({}, { store });
    expect((await api.upload(made.snapshot, made.bytes, { usedBytes: 0, quotaBytes: BACKUP_LIMIT })).ok).toBe(true);
    expect(calls[0]).toMatchObject({ method: 'PUT', body: { version: 1, snapshot: { format: 'fnx-settings' } } });

    expect(await api.upload(made.snapshot, BACKUP_LIMIT + 1)).toEqual({ ok: false, failure: 'over-limit' });
    expect(await api.upload(made.snapshot, BACKUP_LIMIT + 1, { usedBytes: 0, quotaBytes: BACKUP_LIMIT })).toEqual({
      ok: false,
      failure: 'over-limit',
    });
    expect(await api.upload(made.snapshot, 100, { usedBytes: BACKUP_LIMIT - 50, quotaBytes: BACKUP_LIMIT })).toEqual({
      ok: false,
      failure: 'too-big',
    });
    expect(calls).toHaveLength(1);
  });

  it('reads a 413 from the server as too big', async () => {
    const { api, store } = setup(() => json({ version: 1, error: 'quota' }, 413));
    signedIn(store);
    const made = await exportSnapshot({}, { store });
    expect(await api.upload(made.snapshot, made.bytes)).toMatchObject({ ok: false, failure: 'too-big' });
  });

  it('deleting the account forgets the session', async () => {
    const { api, store } = setup();
    signedIn(store);
    expect((await api.deleteAccount()).ok).toBe(true);
    expect(api.session()).toBeUndefined();
  });

  it('never puts the token in an export, and a restore does not bring one back', async () => {
    const { store } = setup();
    signedIn(store);
    store.write('language', 'ar', 1);
    const made = await exportSnapshot({ includePrivate: true }, { store });
    expect(made.text).not.toContain('tok');
    expect(made.snapshot.values.map((item) => item.key)).toEqual(['language']);

    // a hand-made file that carries the token is read without it
    const forged = JSON.stringify({
      ...made.snapshot,
      values: [...made.snapshot.values, { key: SESSION_KEY, v: 1, t: 1, d: { token: 'stolen' } }],
    });
    const read = await readSnapshot(forged, { store });
    expect(read.ok && read.snapshot.values.map((item) => item.key)).toEqual(['language']);
  });
});
