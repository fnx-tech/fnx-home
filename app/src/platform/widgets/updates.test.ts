import { describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { createStoreClient } from './client';
import fixture from './fixtures/store.json';
import { readStore } from './shape';
import {
  type AddedWidget,
  CHECKED_KEY,
  compareVersions,
  dayOf,
  isCheckDue,
  planDownloads,
  planWithdrawals,
  runUpdateCheck,
} from './updates';

const list = () => {
  const store = readStore(structuredClone(fixture));
  if (!store) throw new Error('the fixture must read');
  return store;
};
const gpa = (version: string, tier: AddedWidget['tier']): AddedWidget => ({ id: 'gpa-calculator', version, tier });

describe('what the daily check downloads', () => {
  it('downloads only the added widgets that have a newer version', () => {
    // three widgets are listed; the visitor added one
    const plan = planDownloads(list(), [gpa('1.0.0', 'stable')], { betaOn: false });
    expect(plan).toEqual([
      expect.objectContaining({ id: 'gpa-calculator', version: '1.2.0', file: 'gpa-calculator/1.2.0.js', from: '1.0.0' }),
    ]);
    expect(planDownloads(list(), [], { betaOn: true })).toEqual([]);
  });

  it('asks for nothing when the kept version is the newest, and never for an older one', () => {
    expect(planDownloads(list(), [gpa('1.2.0', 'stable')], { betaOn: false })).toEqual([]);
    expect(planDownloads(list(), [gpa('1.5.0', 'stable')], { betaOn: false })).toEqual([]);
  });

  it('a Beta version is taken only while Beta widgets are on', () => {
    expect(planDownloads(list(), [gpa('1.2.0', 'stable')], { betaOn: false })).toEqual([]);
    expect(planDownloads(list(), [gpa('1.2.0', 'stable')], { betaOn: true })).toEqual([
      expect.objectContaining({ version: '1.3.0', tier: 'beta', from: '1.2.0' }),
    ]);
    expect(planDownloads(list(), [gpa('1.2.0', 'beta')], { betaOn: false })).toEqual([]);
    expect(planDownloads(list(), [gpa('1.2.0', 'beta')], { betaOn: true }).map((d) => d.version)).toEqual(['1.3.0']);
  });

  it('a widget on the withdraw list is reported for removal, a version on it is reported once', () => {
    const added: AddedWidget[] = [
      gpa('1.1.0', 'stable'),
      { id: 'retired-widget', version: '0.2.0', tier: 'stable' },
      gpa('1.2.0', 'stable'),
    ];
    const removals = planWithdrawals(list(), added);
    expect(removals).toEqual([
      { id: 'gpa-calculator', version: '1.1.0', reason: 'Wrong rounding', whole: false },
      { id: 'retired-widget', version: '0.2.0', reason: 'Author asked to remove it', whole: true },
    ]);
    // a version withdrawn on its own moves on to the good version; a whole-widget withdraw downloads nothing
    expect(planDownloads(list(), added, { betaOn: false })).toEqual([
      expect.objectContaining({ id: 'gpa-calculator', from: '1.1.0', version: '1.2.0', tier: 'stable' }),
    ]);
    expect(planWithdrawals(list(), [gpa('1.1.0', 'stable'), gpa('1.1.0', 'stable')])).toHaveLength(1);
  });

  it('compares versions number by number', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  });
});

describe('the daily check', () => {
  const setup = () => {
    const store = createDeviceStore(createMemoryBackend());
    const fetcher = vi.fn(async () => new Response(JSON.stringify(fixture)));
    const client = createStoreClient({ fetcher, store });
    return { store, fetcher, client };
  };

  it('checks at most once a day', async () => {
    const { store, fetcher, client } = setup();
    const keep = vi.fn(async () => ({ ok: true as const, fileId: 'f1' }));
    const noon = new Date(2026, 11, 18, 12).getTime();
    const added = [gpa('1.0.0', 'stable')];

    const first = await runUpdateCheck(added, { betaOn: false }, { client, keep, store, now: () => noon });
    expect(first.ran).toBe(true);
    expect(first.updated).toEqual([{ id: 'gpa-calculator', tier: 'stable', from: '1.0.0', version: '1.2.0', fileId: 'f1' }]);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const second = await runUpdateCheck(added, { betaOn: false }, { client, keep, store, now: () => noon + 3_600_000 });
    expect(second.ran).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const nextDay = await runUpdateCheck(added, { betaOn: false }, { client, keep, store, now: () => noon + 24 * 3_600_000 });
    expect(nextDay.ran).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('records a refused file as failed for the day and reports no update', async () => {
    const { store, client } = setup();
    const keep = vi.fn(async () => ({ ok: false as const, reason: 'fingerprint' as const }));
    const now = () => new Date(2026, 11, 18, 9).getTime();
    const outcome = await runUpdateCheck([gpa('1.0.0', 'stable')], { betaOn: false }, { client, keep, store, now });
    expect(outcome.updated).toEqual([]);
    expect(outcome.failed).toEqual([{ id: 'gpa-calculator', version: '1.2.0', reason: 'fingerprint' }]);
    expect(store.read(CHECKED_KEY, { version: 1 })).toEqual({ day: dayOf(now()), failed: outcome.failed });
  });

  it('two runs that overlap download once: the first claims the day before its downloads finish', async () => {
    const { store, fetcher, client } = setup();
    let release: () => void = () => undefined;
    const keep = vi.fn(
      () =>
        new Promise<{ ok: true; fileId: string }>((resolve) => {
          release = () => resolve({ ok: true, fileId: 'f1' });
        }),
    );
    const now = () => new Date(2026, 11, 18, 12).getTime();
    const added = [gpa('1.0.0', 'stable')];
    const first = runUpdateCheck(added, { betaOn: false }, { client, keep, store, now });
    const second = await runUpdateCheck(added, { betaOn: false }, { client, keep, store, now });
    expect(second.ran).toBe(false);
    await vi.waitFor(() => expect(keep).toHaveBeenCalledTimes(1));
    release();
    expect((await first).ran).toBe(true);
    expect(keep).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not use up the day when the list could not be fetched', async () => {
    const store = createDeviceStore(createMemoryBackend());
    const client = createStoreClient({ fetcher: async () => new Response('', { status: 503 }), store });
    const keep = vi.fn();
    const outcome = await runUpdateCheck([gpa('1.0.0', 'stable')], { betaOn: false }, { client, keep, store });
    expect(outcome.ran).toBe(false);
    expect(keep).not.toHaveBeenCalled();
    expect(isCheckDue(undefined, Date.now())).toBe(true);
    expect(store.read(CHECKED_KEY, { version: 1 })).toBeUndefined();
  });
});
