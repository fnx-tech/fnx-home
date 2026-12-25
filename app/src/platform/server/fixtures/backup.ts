import type { BackupCodeSent, BackupSession, SnapshotFile, SnapshotInfo, SnapshotList, SnapshotSaved } from '../types';

const QUOTA = 25 * 1024 * 1024;

export const snapshotInfoFixture: SnapshotInfo = { id: 'snap-1', createdAt: '2026-10-21T18:30:00Z', bytes: 48_000 };

export const codeSentFixture: BackupCodeSent = { version: 1, ok: true, expiresInSeconds: 600 };

export const sessionFixture: BackupSession = {
  version: 1,
  token: 'fixture-token-not-a-secret',
  expiresAt: '2026-11-21T18:30:00Z',
  quotaBytes: QUOTA,
  usedBytes: 48_000,
};

export const snapshotListFixture: SnapshotList = {
  version: 1,
  snapshots: [snapshotInfoFixture],
  usedBytes: 48_000,
  quotaBytes: QUOTA,
};

export const snapshotSavedFixture: SnapshotSaved = { version: 1, snapshot: snapshotInfoFixture, usedBytes: 48_000 };

export const snapshotFileFixture: SnapshotFile = { version: 1, snapshot: { note: 'a fixture snapshot' } };
