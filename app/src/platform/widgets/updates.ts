import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import type { StoreClient } from './client';
import type { KeepFailure, KeepRequest, KeepResult } from './fileKeeper';
import type { Store, StoreEntry, Tier } from './types';

export const CHECKED_KEY = 'widgets.checked';
export const CHECKED_VERSION = 1;

/** A widget the visitor added from the store: the version kept and the tier chosen when it was added. */
export interface AddedWidget {
  id: string;
  version: string;
  tier: Tier;
}

/** One file to download: a newer version of an added widget. */
export interface Download extends KeepRequest {
  from: string;
  tier: Tier;
}

/** An added widget the withdraw list names: `whole` when the entry has no version. */
export interface Removal {
  id: string;
  version: string;
  reason: string;
  whole: boolean;
}

/** Negative when `a` is older than `b`; both are three whole numbers joined by dots. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** The added widgets that the withdraw list names, one entry per widget and version; a whole-widget entry wins over a version one. */
export function planWithdrawals(store: Store, added: readonly AddedWidget[]): Removal[] {
  const removals = new Map<string, Removal>();
  for (const widget of added) {
    const whole = store.withdraw.find((entry) => entry.id === widget.id && entry.version === undefined);
    const single = store.withdraw.find((entry) => entry.id === widget.id && entry.version === widget.version);
    const match = whole ?? single;
    if (match)
      removals.set(`${widget.id}@${widget.version}`, {
        id: widget.id,
        version: widget.version,
        reason: match.reason,
        whole: whole !== undefined,
      });
  }
  return [...removals.values()];
}

const isWithdrawn = (store: Store, id: string, version: string): boolean =>
  store.withdraw.some((entry) => entry.id === id && (entry.version === undefined || entry.version === version));

/**
 * The files to download: for each added widget, the newest version its channel takes that is newer than the kept one and not
 * withdrawn. A Stable copy takes Stable, or a newer Beta while Beta widgets are on; a Beta copy takes Beta only while they are
 * on (a visitor who turned Beta off keeps what they added but gets no newer Beta). A copy whose own version is withdrawn takes
 * the newest of either channel the visitor allows, so it moves on instead of being hidden. None for a widget withdrawn whole.
 */
export function planDownloads(store: Store, added: readonly AddedWidget[], { betaOn }: { betaOn: boolean }): Download[] {
  const downloads: Download[] = [];
  for (const widget of added) {
    const listed = store.widgets.find((item) => item.id === widget.id);
    if (!listed || store.withdraw.some((entry) => entry.id === widget.id && entry.version === undefined)) continue;
    const own = isWithdrawn(store, widget.id, widget.version);
    const candidates: { tier: Tier; entry: StoreEntry }[] = [];
    if (listed.stable && (widget.tier === 'stable' || own)) candidates.push({ tier: 'stable', entry: listed.stable });
    if (betaOn) candidates.push({ tier: 'beta', entry: listed.beta });
    let target: { tier: Tier; entry: StoreEntry } | undefined;
    for (const candidate of candidates) {
      if (compareVersions(candidate.entry.version, widget.version) <= 0 || isWithdrawn(store, widget.id, candidate.entry.version)) continue;
      if (!target || compareVersions(candidate.entry.version, target.entry.version) > 0) target = candidate;
    }
    if (!target) continue;
    downloads.push({
      id: widget.id,
      from: widget.version,
      version: target.entry.version,
      file: target.entry.file,
      sha256: target.entry.sha256,
      tier: target.tier,
    });
  }
  return downloads;
}

/** Today's date as `YYYY-MM-DD` in the visitor's own time. */
export function dayOf(time: number): string {
  const date = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** True when no check has run today. */
export function isCheckDue(lastDay: string | undefined, now: number): boolean {
  return lastDay !== dayOf(now);
}

/** What the last check kept: its day and the widget versions whose newer file failed (no retry before the next day). */
export interface Checked {
  day: string;
  failed: { id: string; version: string; reason: KeepFailure }[];
}

export interface CheckDeps {
  client: StoreClient;
  /** Downloads, checks and keeps one file (`fetchAndKeep`). */
  keep: (request: KeepRequest) => Promise<KeepResult>;
  store?: DeviceStore;
  now?: () => number;
}

export interface CheckOutcome {
  /** False when today's check was done already or no list could be read; nothing then changed. */
  ran: boolean;
  /** Newer versions now kept, with the channel each came from. The caller points the card's options at `fileId`, then calls `forgetFile` for `from`. */
  updated: { id: string; from: string; version: string; fileId: string; tier: Tier }[];
  failed: Checked['failed'];
  removals: Removal[];
}

/** The last check, as kept. */
export function readChecked(store: DeviceStore = deviceStore): Checked | undefined {
  return store.read<Checked>(CHECKED_KEY, { version: CHECKED_VERSION });
}

/**
 * The daily check (design 6b): at most once a day, one `store.json` read, then one download for each added widget with a newer
 * version, quietly. A file that fails its check leaves the old version running and is not tried again before the next day.
 */
export async function runUpdateCheck(
  added: readonly AddedWidget[],
  { betaOn }: { betaOn: boolean },
  deps: CheckDeps,
): Promise<CheckOutcome> {
  const { client, keep, store = deviceStore, now = Date.now } = deps;
  const none: CheckOutcome = { ran: false, updated: [], failed: [], removals: [] };
  const before = readChecked(store);
  if (!isCheckDue(before?.day, now())) return none;

  // The day is claimed before anything is awaited, so a second run (two tabs, a double mount) finds it taken and downloads nothing.
  store.write(CHECKED_KEY, { day: dayOf(now()), failed: [] } satisfies Checked, CHECKED_VERSION);
  const result = await client.load();
  // A failed fetch shows the kept list; nothing is downloaded from it and the day stays open for the next try.
  if (!result.store || result.failure) {
    if (before) store.write(CHECKED_KEY, before, CHECKED_VERSION);
    else store.remove(CHECKED_KEY);
    return none;
  }

  const updated: CheckOutcome['updated'] = [];
  const failed: CheckOutcome['failed'] = [];
  for (const download of planDownloads(result.store, added, { betaOn })) {
    const kept = await keep(download);
    if (kept.ok)
      updated.push({ id: download.id, from: download.from, version: download.version, fileId: kept.fileId, tier: download.tier });
    else failed.push({ id: download.id, version: download.version, reason: kept.reason });
  }
  store.write(CHECKED_KEY, { day: dayOf(now()), failed } satisfies Checked, CHECKED_VERSION);
  // A version withdrawn on its own is not removed when its copy moved on to a good version.
  const removals = planWithdrawals(result.store, added).filter(
    (removal) => removal.whole || !updated.some((update) => update.id === removal.id && update.from === removal.version),
  );
  return { ran: true, updated, failed, removals };
}
