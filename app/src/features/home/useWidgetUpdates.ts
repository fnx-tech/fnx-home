import { useEffect, useRef } from 'react';
import { type CopyInfo, DEFAULT_OPTIONS, type StoreWidgetOptions } from '../../cards/store-widget/options';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { type StoreClient, storeClient } from '../../platform/widgets/client';
import { fetchAndKeep, forgetFile, type KeepRequest, type KeepResult } from '../../platform/widgets/fileKeeper';
import type { Store, StoreEntry, StoreWidget } from '../../platform/widgets/types';
import { type AddedWidget, compareVersions, runUpdateCheck } from '../../platform/widgets/updates';

const CARD_ID = 'store-widget';

type Settings = Pick<CardSettings, 'entries' | 'storedOptions' | 'setOptions' | 'hide' | 'show'>;

export interface WidgetUpdateDeps {
  client?: StoreClient;
  keep?: (request: KeepRequest) => Promise<KeepResult>;
  /** Deletes a kept file once no copy points at it. */
  forget?: (id: string, version: string) => Promise<void>;
  store?: DeviceStore;
  now?: () => number;
}

export interface WidgetUpdateOptions extends WidgetUpdateDeps {
  /** The visitor's Show Beta widgets switch: while it is off a Beta copy gets no newer Beta, and while it is on a Stable copy moves to a newer Beta. Defaults to on. */
  betaOn?: boolean;
}

interface Copy {
  id: string;
  options: StoreWidgetOptions;
}

/** The copies of the host card that run a store widget; a copy with no widget set, or one from a link or a file, is not the store's to update. */
function storeCopies({ entries, storedOptions }: Settings): Copy[] {
  const copies: Copy[] = [];
  for (const entry of entries) {
    if (entry.cardId !== CARD_ID) continue;
    const stored = storedOptions(entry.id);
    if (typeof stored !== 'object' || stored === null) continue;
    const options = { ...DEFAULT_OPTIONS, ...(stored as Partial<StoreWidgetOptions>) };
    if (options.from === 'store' && options.id !== '' && options.version !== '') copies.push({ id: entry.id, options });
  }
  return copies;
}

/** One entry per widget version, since one download serves every copy of it; a Stable copy stands for the version when copies differ in tier. */
function addedFrom(copies: readonly Copy[]): AddedWidget[] {
  const added = new Map<string, AddedWidget>();
  for (const { options } of copies) {
    const key = `${options.id}@${options.version}`;
    if (added.get(key)?.tier === 'stable') continue;
    added.set(key, { id: options.id, version: options.version, tier: options.tier });
  }
  return [...added.values()];
}

const entryOf = (widget: StoreWidget | undefined, version: string): StoreEntry | undefined =>
  [widget?.stable, widget?.beta].find((entry): entry is StoreEntry => entry?.version === version);

function infoOf(entry: StoreEntry): CopyInfo {
  return { name: entry.name, author: entry.author, sizes: entry.sizes, outside: entry.outside };
}

/** Beta moves to Stable when the reviewed version is at least the one the copy runs. */
function tierFor(widget: StoreWidget | undefined, options: StoreWidgetOptions): StoreWidgetOptions['tier'] {
  if (options.tier !== 'beta' || !widget?.stable) return options.tier;
  return compareVersions(widget.stable.version, options.version) >= 0 ? 'stable' : 'beta';
}

/**
 * The daily check applied to the page (design 6b): a newer kept version is written into the copy's options, a Beta copy whose
 * version is now reviewed becomes Stable, and a copy the withdraw list names, with no good version to move to, is hidden with the store's reason in its options
 * (nothing is deleted, FT-C9). A hidden or withdrawn copy is still updated: it moves to a good version, its withdraw is cleared, and it is shown again only if the withdraw had hidden it. Nothing is read or changed when today's check was done, no list
 * could be fetched or no store widget was added.
 */
export async function applyWidgetUpdates(settings: Settings, options: WidgetUpdateOptions = {}): Promise<void> {
  const { betaOn = true, client = storeClient, store, now } = options;
  const keep = options.keep ?? ((request: KeepRequest) => fetchAndKeep(request, { store }));
  const forget = options.forget ?? ((id: string, version: string) => forgetFile(id, version, { store }));
  const copies = storeCopies(settings);
  const added = addedFrom(copies);
  if (added.length === 0) return;

  const outcome = await runUpdateCheck(added, { betaOn }, { client, keep, store, now });
  if (!outcome.ran) return;
  const list: Store | undefined = client.readKept()?.store;
  const widgetOf = (id: string) => list?.widgets.find((widget) => widget.id === id);
  // The page may have changed while files downloaded, so each copy is read again at the moment it is written: only the fields
  // this run changes are put onto the current options, never a snapshot taken before the downloads. `patched` holds what this
  // run wrote, since the page's own options catch up only after its next render.
  const ids = storeCopies(settings).map((copy) => copy.id);
  const patched = new Map<string, Partial<StoreWidgetOptions>>();
  const current = (id: string): StoreWidgetOptions => ({
    ...DEFAULT_OPTIONS,
    ...(settings.storedOptions(id) as Partial<StoreWidgetOptions>),
    ...patched.get(id),
  });
  const patch = (id: string, fields: Partial<StoreWidgetOptions>) => {
    patched.set(id, { ...patched.get(id), ...fields });
    settings.setOptions(id, { ...current(id) });
  };
  const running = () =>
    ids.map((id): [string, StoreWidgetOptions] => [id, current(id)]).filter(([, copy]) => copy.from === 'store' && copy.id !== '');

  for (const removal of outcome.removals) {
    for (const [id, copy] of running()) {
      if (copy.id !== removal.id || copy.version !== removal.version) continue;
      if (copy.withdrawn !== removal.reason) {
        const onPage = settings.entries.find((entry) => entry.id === id)?.onPage !== false;
        patch(id, { withdrawn: removal.reason, hiddenByWithdraw: copy.withdrawn !== '' ? copy.hiddenByWithdraw : onPage });
      }
      settings.hide(id);
    }
  }

  for (const update of outcome.updated) {
    const widget = widgetOf(update.id);
    const listed = widget?.versions.find((item) => item.version === update.version);
    const entry = entryOf(widget, update.version);
    for (const [id, copy] of running()) {
      if (copy.id !== update.id || copy.version !== update.from) continue;
      const next: StoreWidgetOptions = { ...copy, version: update.version };
      patch(id, {
        version: update.version,
        file: listed?.file ?? copy.file,
        sha256: listed?.sha256 ?? copy.sha256,
        info: entry ? infoOf(entry) : copy.info,
        tier: tierFor(widget, { ...next, tier: update.tier }),
        withdrawn: '',
        hiddenByWithdraw: false,
      });
      if (copy.withdrawn !== '' && copy.hiddenByWithdraw) settings.show(id);
    }
    const stillUsed = running().some(([, copy]) => copy.id === update.id && copy.version === update.from);
    if (!stillUsed) await forget(update.id, update.from);
  }

  // A withdraw the store no longer lists is lifted: the placeholder goes and the copy comes back if the withdraw hid it.
  for (const [id, copy] of running()) {
    if (copy.withdrawn === '') continue;
    if (outcome.removals.some((removal) => removal.id === copy.id && removal.version === copy.version)) continue;
    patch(id, { withdrawn: '', hiddenByWithdraw: false });
    if (copy.hiddenByWithdraw) settings.show(id);
  }

  // A copy already on the newest version has nothing to download but may still have become Stable.
  for (const [id, copy] of running()) {
    const tier = tierFor(widgetOf(copy.id), copy);
    if (tier !== copy.tier) patch(id, { tier });
  }
}

/** Runs the update check once when the page opens. */
export function useWidgetUpdates(settings: CardSettings, options: WidgetUpdateOptions = {}): void {
  const latest = useRef(settings);
  const latestOptions = useRef(options);
  useEffect(() => {
    latest.current = settings;
    latestOptions.current = options;
  });
  useEffect(() => {
    const proxy: Settings = {
      get entries() {
        return latest.current.entries;
      },
      storedOptions: (id) => latest.current.storedOptions(id),
      setOptions: (id, next) => latest.current.setOptions(id, next),
      hide: (id) => latest.current.hide(id),
      show: (id) => latest.current.show(id),
    };
    void applyWidgetUpdates(proxy, latestOptions.current).catch(() => undefined);
  }, []);
}
