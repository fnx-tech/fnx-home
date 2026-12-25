import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type BackupApi, createBackupApi, SESSION_KEY, SESSION_VERSION } from '../../platform/server/backup';
import { createServerClient } from '../../platform/server/client';
import { codeSentFixture, sessionFixture, snapshotInfoFixture } from '../../platform/server/fixtures/backup';
import { okFixture } from '../../platform/server/fixtures/usage';
import type { SnapshotList } from '../../platform/server/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { CloudBackup } from './CloudBackup';
import en from './words/en.json';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const QUOTA = 25 * 1024 * 1024;

function server(initial: SnapshotList['snapshots'] = [snapshotInfoFixture]) {
  const state = {
    snapshots: [...initial],
    wrongCode: false,
    quota: QUOTA,
    codeSeconds: 600,
    // a download or restore of a copy waits here until the test lets it go
    gate: undefined as Promise<void> | undefined,
    requests: [] as string[],
  };
  const fetcher: typeof fetch = async (url, init) => {
    const method = init?.method ?? 'GET';
    const path = new URL(String(url)).pathname.replace('/api', '');
    state.requests.push(`${method} ${path}`);
    if (path === '/backup/code') return json({ ...codeSentFixture, expiresInSeconds: state.codeSeconds });
    if (path === '/backup/session')
      return state.wrongCode
        ? json({ version: 1, error: 'wrong-code' }, 401)
        : json({ ...sessionFixture, expiresAt: '2099-01-01T00:00:00Z' });
    if (path === '/backup/account') return json(okFixture);
    if (method === 'DELETE') {
      state.snapshots = state.snapshots.filter((item) => !path.endsWith(item.id));
      return json(okFixture);
    }
    if (method === 'PUT') {
      const saved = { ...snapshotInfoFixture, id: `snap-${state.snapshots.length + 2}` };
      state.snapshots.push(saved);
      return json({ version: 1, snapshot: saved, usedBytes: 1 });
    }
    if (path.endsWith('/snapshots')) return json({ version: 1, snapshots: state.snapshots, usedBytes: 48_000, quotaBytes: state.quota });
    await state.gate;
    return json({ version: 1, snapshot: { format: 'fnx-settings', cloud: path } });
  };
  return { state, fetcher };
}

function show(
  options: {
    signedIn?: boolean;
    snapshots?: SnapshotList['snapshots'];
    quota?: number;
    override?: Partial<BackupApi>;
    hold?: Promise<void>;
    codeSeconds?: number;
    locale?: string;
  } = {},
) {
  const store = createDeviceStore(createMemoryBackend());
  const { state, fetcher } = server(options.snapshots);
  const client = createServerClient({ base: 'https://server.test/api', fetcher, store });
  state.quota = options.quota ?? QUOTA;
  state.codeSeconds = options.codeSeconds ?? 600;
  state.gate = options.hold;
  const api = { ...createBackupApi({ client, store, now: () => Date.parse('2026-10-22T10:00:00Z') }), ...options.override };
  if (options.signedIn) store.write(SESSION_KEY, { token: 'tok', expiresAt: '2099-01-01T00:00:00Z' }, SESSION_VERSION);
  const onRestore = vi.fn(async (_text: string) => {});
  const onSave = vi.fn((_text: string, _name: string) => {});
  render(
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <CloudBackup
          store={store}
          api={api}
          locale={options.locale ?? 'en'}
          includeFiles={false}
          includePrivate={false}
          onRestore={onRestore}
          onSave={onSave}
        />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>,
  );
  return { store, state, onRestore, onSave };
}

afterEach(cleanup);

describe('cloud backup', () => {
  it('shows the sign-in when signed out, and asks nothing of the server yet', () => {
    const { state } = show();
    expect(screen.getByRole('textbox', { name: en['cloud.email'] })).toBeInTheDocument();
    expect(screen.queryByText(en['cloud.snapshots'])).not.toBeInTheDocument();
    expect(state.requests).toEqual([]);
  });

  it('asks for a code, then signs in with it and lists the copies', async () => {
    const { state, store } = show();
    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.email'] }), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.send-code'] }));
    expect(await screen.findByText(/We sent a 6-digit code to me@example.com/)).toBeInTheDocument();
    expect(state.requests).toEqual(['POST /backup/code']);

    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.code'] }), { target: { value: '123456' } });
    await waitFor(() => expect(screen.getByText(en['cloud.snapshots'])).toBeInTheDocument());
    expect(state.requests).toContain('POST /backup/session');
    expect(state.requests).toContain('GET /backup/snapshots');
    expect(store.keys()).toContain(SESSION_KEY);
    expect(await screen.findByText(/Space used/)).toBeInTheDocument();
  });

  it('refuses a bad email without a request, and says so for a wrong code', async () => {
    const { state } = show();
    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.email'] }), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.send-code'] }));
    expect(await screen.findByText(en['cloud.error.email'])).toBeInTheDocument();
    expect(state.requests).toEqual([]);

    state.wrongCode = true;
    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.email'] }), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.send-code'] }));
    fireEvent.change(await screen.findByRole('textbox', { name: en['cloud.code'] }), { target: { value: '000000' } });
    expect(await screen.findByText(en['cloud.error.code'])).toBeInTheDocument();
  });

  it('saves a copy and lists it', async () => {
    const { state } = show({ signedIn: true });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.save'] }));
    await waitFor(() => expect(screen.getAllByText(/Copy of/)).toHaveLength(2));
    expect(state.requests).toContain('PUT /backup/snapshots');
  });

  it('downloads a copy as a file and hands one to restore', async () => {
    const { onSave, onRestore } = show({ signedIn: true });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.download'] }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [text = '', name = ''] = onSave.mock.calls[0] ?? [];
    expect(name).toMatch(/^fnx-settings-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(text)).toMatchObject({ format: 'fnx-settings' });

    fireEvent.click(screen.getByRole('button', { name: en['cloud.restore'] }));
    await waitFor(() => expect(onRestore).toHaveBeenCalled());
  });

  it('asks before it deletes a copy, and deletes nothing on cancel', async () => {
    const { state } = show({ signedIn: true });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.delete'] }));
    expect(await screen.findByText(en['cloud.delete.title'])).toBeInTheDocument();
    expect(state.requests.some((request) => request.startsWith('DELETE'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: en['backup.cancel'] }));
    await waitFor(() => expect(screen.queryByText(en['cloud.delete.title'])).not.toBeInTheDocument());
    expect(state.requests.some((request) => request.startsWith('DELETE'))).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: en['cloud.delete'] }));
    await screen.findByText(en['cloud.delete.title']);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: en['cloud.delete'] }));
    await waitFor(() => expect(state.requests).toContain('DELETE /backup/snapshots/snap-1'));
    expect(await screen.findByText(en['cloud.empty'])).toBeInTheDocument();
  });

  it('signs out on this device only', async () => {
    const { store, state } = show({ signedIn: true });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.sign-out'] }));
    expect(await screen.findByRole('textbox', { name: en['cloud.email'] })).toBeInTheDocument();
    expect(store.keys()).not.toContain(SESSION_KEY);
    expect(state.requests.some((request) => request.startsWith('DELETE'))).toBe(false);
  });

  it('says the file could not be made, and frees the button, when making the copy throws', async () => {
    const { store } = show({ signedIn: true });
    await screen.findByText(/Copy of/);
    vi.spyOn(store, 'keys').mockImplementation(() => {
      throw new Error('storage gone');
    });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.save'] }));
    expect(await screen.findByText(en['cloud.error.save'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en['cloud.save'] })).toBeEnabled();
  });

  it('asks the server once for a copy clicked twice, and holds every copy button meanwhile', async () => {
    let release = () => {};
    const { state, onSave } = show({ signedIn: true, hold: new Promise<void>((resolve) => (release = resolve)) });
    await screen.findByText(/Copy of/);
    const download = screen.getByRole('button', { name: en['cloud.download'] });
    fireEvent.click(download);
    fireEvent.click(download);
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.restore'] })).toBeDisabled());
    expect(screen.getByRole('button', { name: en['cloud.download'] })).toBeDisabled();
    release();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(state.requests.filter((request) => request === 'GET /backup/snapshots/snap-1')).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.restore'] })).toBeEnabled());
  });

  it('says too many requests, in its own words, for a 429 answer when asking for a code and when saving', async () => {
    const tooMany = async () => ({ ok: false as const, failure: 'status' as const, status: 429 });
    show({ override: { requestCode: tooMany } });
    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.email'] }), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.send-code'] }));
    expect(await screen.findByText('Too many requests. Try again in a few minutes.')).toBeInTheDocument();
    expect(screen.queryByText(en['cloud.error.network'])).toBeNull();
    cleanup();

    show({ signedIn: true, override: { upload: tooMany } });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.save'] }));
    expect(await screen.findByText('Too many requests. Try again in a few minutes.')).toBeInTheDocument();
  });

  it('says too many requests in Arabic', async () => {
    show({
      locale: 'ar',
      override: { requestCode: async () => ({ ok: false, failure: 'status', status: 429 }) },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /البريد/ }), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /رمز/ }));
    expect(await screen.findByText('طلبات كثيرة. حاول مجددًا بعد بضع دقائق.')).toBeInTheDocument();
  });

  it('holds the buttons while a copy is being deleted, asks the server once, and says when it fails', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const remove = vi.fn(async () => {
      await gate;
      return { ok: false as const, failure: 'status' as const, status: 429 };
    });
    show({ signedIn: true, override: { remove } });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.delete'] }));
    await screen.findByText(en['cloud.delete.title']);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: en['cloud.delete'] }));
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.save'] })).toBeDisabled());
    expect(screen.getByRole('button', { name: en['cloud.account.delete'] })).toBeDisabled();
    release();
    expect(await screen.findByText('Too many requests. Try again in a few minutes.')).toBeInTheDocument();
    expect(remove).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.save'] })).toBeEnabled());
  });

  it('says the server could not be reached, and frees the buttons, when deleting a copy or the account throws', async () => {
    const boom = vi.fn(async () => {
      throw new Error('offline');
    });
    show({ signedIn: true, override: { remove: boom, deleteAccount: boom } });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.delete'] }));
    await screen.findByText(en['cloud.delete.title']);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: en['cloud.delete'] }));
    expect(await screen.findByText(en['cloud.error.network'])).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.account.delete'] })).toBeEnabled());

    fireEvent.click(screen.getByRole('button', { name: en['cloud.account.delete'] }));
    await screen.findByText(en['cloud.account.title']);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: en['cloud.account.delete'] }));
    await waitFor(() => expect(boom).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole('button', { name: en['cloud.save'] })).toBeEnabled());
    expect(screen.getByText(en['cloud.error.network'])).toBeInTheDocument();
  });

  it('draws an empty space bar, not a broken one, when the quota is 0', async () => {
    show({ signedIn: true, quota: 0 });
    const bar = await screen.findByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow') ?? '0').not.toMatch(/NaN|Infinity/);
    expect(bar.outerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('tells a copy over the size limit to turn off pictures and files, not to delete an older copy', async () => {
    show({
      signedIn: true,
      override: { upload: async () => ({ ok: false, failure: 'over-limit' }) },
    });
    await screen.findByText(/Copy of/);
    fireEvent.click(screen.getByRole('button', { name: en['cloud.save'] }));
    expect(await screen.findByText(en['cloud.error.over-limit'])).toBeInTheDocument();
    expect(screen.queryByText(en['cloud.error.too-big'])).not.toBeInTheDocument();
  });

  const askForCode = async () => {
    fireEvent.change(screen.getByRole('textbox', { name: en['cloud.email'] }), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: en['cloud.send-code'] }));
    await screen.findByRole('textbox', { name: en['cloud.code'] });
  };

  it('says the code works for 10 minutes when the server sent a fresh one', async () => {
    show({ codeSeconds: 600 });
    await askForCode();
    expect(screen.getByText(/We sent a 6-digit code to me@example.com. It works for 10 minutes./)).toBeInTheDocument();
  });

  it('says a code was already sent, with the minutes left rounded up, when the server answers with less time', async () => {
    show({ codeSeconds: 61 });
    await askForCode();
    expect(screen.getByText('A code was already sent to me@example.com. It works for 2 more minutes.')).toBeInTheDocument();
    expect(screen.queryByText(/We sent a 6-digit code/)).not.toBeInTheDocument();
  });

  it('says one more minute for the last minute, and in Arabic uses the right plural', async () => {
    show({ codeSeconds: 30 });
    await askForCode();
    expect(screen.getByText('A code was already sent to me@example.com. It works for 1 more minute.')).toBeInTheDocument();
    cleanup();
    show({ codeSeconds: 200, locale: 'ar' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getAllByRole('button')[0] as HTMLElement);
    expect(await screen.findByText(/يبقى صالحًا لمدة 4 دقائق أخرى/)).toBeInTheDocument();
  });
});
