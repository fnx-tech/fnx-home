/**
 * The cloud backup calls: an emailed code signs the visitor in, then a snapshot (the export file of
 * `platform/store/snapshot.ts`) is saved, listed, downloaded and deleted. Everything goes through the server client, so in
 * development and tests, where `SERVER_BASE` is empty, it all runs on the fixtures.
 */
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { BACKUP_LIMIT, type Snapshot } from '../store/snapshot';
import { type ServerClient, type ServerFailure, type ServerResult, serverClient } from './client';
import { ENDPOINTS } from './endpoints';
import type { Ok, SnapshotFile, SnapshotList, SnapshotSaved } from './types';

/** The sign-in token and when it ends. It stays on this device: `NEVER_EXPORTED_KEYS` keeps it out of every snapshot. */
export const SESSION_KEY = 'backup.token';
export const SESSION_VERSION = 1;

export interface StoredSession {
  token: string;
  /** An ISO time. */
  expiresAt: string;
}

/** Why a backup call gave no answer: the server's failures, plus no (or an ended) sign-in, a snapshot over the size limit ('over-limit'), and one that does not fit the space left ('too-big', also what the server's 413 gives). */
export type BackupFailure = ServerFailure | 'signed-out' | 'too-big' | 'over-limit';

export type BackupResult<T> = { ok: true; data: T } | { ok: false; failure: BackupFailure; status?: number };

/** How much room the account has, as the last list or sign-in said. */
export interface Space {
  usedBytes: number;
  quotaBytes: number;
}

export interface BackupApi {
  /** The signed-in session, or undefined when there is none or it has ended. */
  session: () => StoredSession | undefined;
  requestCode: (email: string) => Promise<BackupResult<{ expiresInSeconds: number }>>;
  /** Trades the emailed code for a session and keeps it on this device. */
  signIn: (email: string, code: string) => Promise<BackupResult<Space>>;
  /** Forgets the session on this device; the server session simply ends. */
  signOut: () => void;
  list: () => Promise<BackupResult<SnapshotList>>;
  /** Saves the snapshot. Refused without a request when it is over the 25 MB limit or the room left (`space`). */
  upload: (snapshot: Snapshot, bytes: number, space?: Space) => Promise<BackupResult<SnapshotSaved>>;
  download: (id: string) => Promise<BackupResult<SnapshotFile>>;
  remove: (id: string) => Promise<BackupResult<Ok>>;
  /** Deletes every snapshot and the account, then forgets the session. */
  deleteAccount: () => Promise<BackupResult<Ok>>;
}

export interface BackupApiDeps {
  /** Defaults to the app's server client. */
  client?: ServerClient;
  /** Defaults to the app's store. */
  store?: DeviceStore;
  now?: () => number;
}

const isSession = (value: unknown): value is StoredSession =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as StoredSession).token === 'string' &&
  typeof (value as StoredSession).expiresAt === 'string';

/** The stored session if it is one and has not ended at `now`, else undefined. */
export function liveSession(value: unknown, now: number): StoredSession | undefined {
  return isSession(value) && Date.parse(value.expiresAt) > now ? value : undefined;
}

export function createBackupApi({ client = serverClient, store = deviceStore, now = Date.now }: BackupApiDeps = {}): BackupApi {
  function session(): StoredSession | undefined {
    return liveSession(store.read<unknown>(SESSION_KEY, { version: SESSION_VERSION }), now());
  }

  const signOut = () => store.remove(SESSION_KEY);

  /** A call with the token. A 401 means the session ended, so it is forgotten here and the caller shows the sign-in. */
  async function withToken<T>(run: (token: string) => Promise<ServerResult<T>>): Promise<BackupResult<T>> {
    const current = session();
    if (!current) {
      signOut();
      return { ok: false, failure: 'signed-out' };
    }
    const result: BackupResult<T> = await run(current.token);
    if (result.ok) return result;
    if (result.failure === 'status' && result.status === 401) {
      signOut();
      return { ok: false, failure: 'signed-out', status: 401 };
    }
    if (result.failure === 'status' && result.status === 413) return { ok: false, failure: 'too-big', status: 413 };
    return result;
  }

  return {
    session,
    requestCode: async (email) => {
      const result = await client.call(ENDPOINTS.backupCode, { body: { email } });
      return result.ok ? { ok: true, data: { expiresInSeconds: result.data.expiresInSeconds } } : result;
    },
    signIn: async (email, code) => {
      const result = await client.call(ENDPOINTS.backupSession, { body: { email, code } });
      if (!result.ok) return result;
      store.write<StoredSession>(SESSION_KEY, { token: result.data.token, expiresAt: result.data.expiresAt }, SESSION_VERSION);
      return { ok: true, data: { usedBytes: result.data.usedBytes, quotaBytes: result.data.quotaBytes } };
    },
    signOut,
    list: () => withToken((token) => client.call(ENDPOINTS.backupList, { token })),
    upload: async (snapshot, bytes, space) => {
      if (bytes > BACKUP_LIMIT) return { ok: false, failure: 'over-limit' };
      if (space && bytes > space.quotaBytes - space.usedBytes) return { ok: false, failure: 'too-big' };
      return withToken((token) => client.call(ENDPOINTS.backupUpload, { token, body: { version: 1, snapshot } }));
    },
    download: (id) => withToken((token) => client.call(ENDPOINTS.backupDownload, { token, params: { id } })),
    remove: (id) => withToken((token) => client.call(ENDPOINTS.backupDelete, { token, params: { id } })),
    deleteAccount: async () => {
      const result = await withToken<Ok>((token) => client.call(ENDPOINTS.accountDelete, { token }));
      if (result.ok) signOut();
      return result;
    },
  };
}

/** The app's cloud backup calls. */
export const backupApi: BackupApi = createBackupApi();
