import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_OPTIONS, type StoreWidgetOptions } from '../../cards/store-widget/options';
import type { CardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { createStoreClient } from '../../platform/widgets/client';
import fixture from '../../platform/widgets/fixtures/store.json';
import { applyWidgetUpdates, useWidgetUpdates } from './useWidgetUpdates';

const noon = new Date(2026, 11, 18, 12).getTime();
const oldInfo = { name: { en: 'Old name', ar: 'اسم قديم' }, author: 'Fenix', sizes: [{ w: 1, h: 1 }], outside: [] };

const copyOf = (version: string, extra: Partial<StoreWidgetOptions> = {}, id = 'gpa-calculator'): StoreWidgetOptions => ({
  ...DEFAULT_OPTIONS,
  id,
  from: 'store',
  version,
  info: oldInfo,
  ...extra,
});

/** The three calls the update uses, over a plain list of copies; `hidden` collects the ids hidden. */
function fakeSettings(copies: Record<string, StoreWidgetOptions>) {
  const kept: Record<string, unknown> = { ...copies };
  const hidden: string[] = [];
  const shown: string[] = [];
  const settings = {
    get entries() {
      return Object.keys(copies).map((id) => ({ id, cardId: 'store-widget', onPage: !hidden.includes(id) }));
    },
    storedOptions: (id: string) => kept[id],
    setOptions: (id: string, next: Record<string, unknown>) => {
      kept[id] = next;
    },
    hide: (id: string) => {
      hidden.push(id);
    },
    show: (id: string) => {
      shown.push(id);
      hidden.splice(hidden.indexOf(id), 1);
    },
  } as unknown as CardSettings;
  return { settings, kept: kept as Record<string, StoreWidgetOptions>, hidden, shown };
}

function setup(online = true) {
  const store = createDeviceStore(createMemoryBackend());
  const fetcher = vi.fn(async () => {
    if (!online) throw new TypeError('offline');
    return new Response(JSON.stringify(fixture));
  });
  const client = createStoreClient({ fetcher, store });
  const keep = vi.fn(async () => ({ ok: true as const, fileId: 'f1' }));
  const forget = vi.fn(async () => undefined);
  return { store, fetcher, deps: { client, keep, forget, store, now: () => noon } };
}

describe('updates on the page', () => {
  it('swaps a newer Stable version quietly and forgets the old file', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.0.0') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-2']).toMatchObject({
      version: '1.2.0',
      tier: 'stable',
      file: 'gpa-calculator/1.2.0.js',
      sha256: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      info: {
        name: { en: 'GPA calculator' },
        sizes: [
          { w: 2, h: 2 },
          { w: 4, h: 3 },
        ],
      },
    });
    expect(deps.forget).toHaveBeenCalledWith('gpa-calculator', '1.0.0');
  });

  it('does not move a Stable copy to a newer Beta while Show Beta widgets is off', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.2.0') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(deps.keep).not.toHaveBeenCalled();
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', tier: 'stable' });
  });

  it('moves a Stable copy to a newer Beta while Show Beta widgets is on', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.2.0') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: true });
    expect(kept['store-widget-2']).toMatchObject({ version: '1.3.0', tier: 'beta' });
  });

  it('keeps a Beta visitor on Beta while the newest version is a Beta one', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.2.0', { tier: 'beta' }) });
    await applyWidgetUpdates(settings, { ...deps, betaOn: true });
    expect(kept['store-widget-2']).toMatchObject({ version: '1.3.0', tier: 'beta' });
  });

  it('moves a Beta copy to Stable when the reviewed version is the one it runs', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.2.0', { tier: 'beta' }) });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(deps.keep).not.toHaveBeenCalled();
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', tier: 'stable' });
  });

  it('hides a widget withdrawn whole at the next check, with the store reason, and downloads nothing', async () => {
    const { deps } = setup();
    const { settings, kept, hidden } = fakeSettings({
      'store-widget-3': copyOf('0.2.0', {}, 'retired-widget'),
      'store-widget-4': copyOf('1.2.0'),
    });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(hidden).toEqual(['store-widget-3']);
    expect(kept['store-widget-3']?.withdrawn).toBe('Author asked to remove it');
    expect(kept['store-widget-4']?.withdrawn).toBe('');
    expect(deps.keep).not.toHaveBeenCalled();
  });

  it('moves a copy whose version is withdrawn to the good version instead of hiding it', async () => {
    const { deps } = setup();
    const { settings, kept, hidden } = fakeSettings({ 'store-widget-2': copyOf('1.1.0') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(hidden).toEqual([]);
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', tier: 'stable', withdrawn: '' });
  });

  it('hides a copy whose version is withdrawn when no good version exists', async () => {
    const { deps } = setup();
    const { settings, kept, hidden } = fakeSettings({ 'store-widget-2': copyOf('1.1.0') });
    deps.keep.mockResolvedValue({ ok: false as const, reason: 'download' as const } as never);
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(hidden).toEqual(['store-widget-2']);
    expect(kept['store-widget-2']?.withdrawn).toBe('Wrong rounding');
  });

  it('still updates a copy the visitor hid from the page', async () => {
    const { deps } = setup();
    const { settings, kept, hidden } = fakeSettings({ 'store-widget-2': copyOf('1.0.0') });
    settings.hide('store-widget-2');
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-2']?.version).toBe('1.2.0');
    expect(hidden).toEqual(['store-widget-2']);
  });

  it('moves a withdrawn, hidden copy to a good version, clears the withdraw and shows it again', async () => {
    const { deps } = setup();
    const { settings, kept, hidden, shown } = fakeSettings({
      'store-widget-2': copyOf('1.1.0', { withdrawn: 'Wrong rounding', hiddenByWithdraw: true }),
    });
    settings.hide('store-widget-2');
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', withdrawn: '', hiddenByWithdraw: false });
    expect(shown).toEqual(['store-widget-2']);
    expect(hidden).toEqual([]);
    expect(deps.forget).toHaveBeenCalledWith('gpa-calculator', '1.1.0');
  });

  it('leaves a copy hidden that the visitor had hidden before the withdraw', async () => {
    const { deps } = setup();
    const { settings, kept, shown } = fakeSettings({ 'store-widget-2': copyOf('1.1.0', { withdrawn: 'Wrong rounding' }) });
    settings.hide('store-widget-2');
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', withdrawn: '' });
    expect(shown).toEqual([]);
  });

  it('remembers that the withdraw hid a copy that was on the page', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-3': copyOf('0.2.0', {}, 'retired-widget') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-3']).toMatchObject({ withdrawn: 'Author asked to remove it', hiddenByWithdraw: true });
  });

  it('lifts a withdraw the store no longer lists and shows the copy', async () => {
    const { deps } = setup();
    const { settings, kept, shown } = fakeSettings({
      'store-widget-2': copyOf('1.2.0', { withdrawn: 'Old reason', hiddenByWithdraw: true }),
    });
    settings.hide('store-widget-2');
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-2']).toMatchObject({ version: '1.2.0', withdrawn: '', hiddenByWithdraw: false });
    expect(shown).toEqual(['store-widget-2']);
  });

  it('keeps what a widget saved while the update waited', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.0.0'), 'store-widget-3': copyOf('1.2.0', { tier: 'beta' }) });
    deps.forget.mockImplementation(async () => {
      kept['store-widget-3'] = { ...kept['store-widget-3'], settings: { saved: 1 } } as StoreWidgetOptions;
    });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(kept['store-widget-3']).toMatchObject({ tier: 'stable', settings: { saved: 1 } });
  });

  it('keeps the old file while another copy still runs that version', async () => {
    const { deps } = setup();
    const { settings, kept } = fakeSettings({ 'store-widget-2': copyOf('1.0.0'), 'store-widget-3': copyOf('1.0.0') });
    await applyWidgetUpdates(settings, { ...deps, betaOn: false });
    expect(deps.keep).toHaveBeenCalledTimes(1);
    expect(kept['store-widget-2']?.version).toBe('1.2.0');
    expect(kept['store-widget-3']?.version).toBe('1.2.0');
    expect(deps.forget).toHaveBeenCalledTimes(1);
  });

  it('offline changes nothing', async () => {
    const { deps } = setup(false);
    const { settings, kept, hidden } = fakeSettings({ 'store-widget-2': copyOf('1.0.0'), 'store-widget-3': copyOf('1.1.0') });
    const before = structuredClone(kept);
    await applyWidgetUpdates(settings, { ...deps, betaOn: true });
    expect(kept).toEqual(before);
    expect(hidden).toEqual([]);
    expect(deps.keep).not.toHaveBeenCalled();
  });

  it('makes no request when no store widget was added', async () => {
    const { deps, fetcher } = setup();
    const { settings } = fakeSettings({ 'store-widget-2': copyOf('1.0.0', { from: 'file' }), 'store-widget-3': DEFAULT_OPTIONS });
    await applyWidgetUpdates(settings, deps);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('runs once when the page opens, not again on a later render', async () => {
    const { deps, fetcher } = setup();
    const { settings } = fakeSettings({ 'store-widget-2': copyOf('1.0.0') });
    const { rerender } = renderHook(() => useWidgetUpdates(settings, { ...deps, betaOn: false }));
    await waitFor(() => expect(deps.keep).toHaveBeenCalledTimes(1));
    rerender();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
