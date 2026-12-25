import { describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from './createDeviceStore';
import type { StorageBackend } from './StorageBackend';

export interface SuiteBackend {
  backend: StorageBackend;
  /** Changes a key as another tab would, and tells subscribers. */
  changeExternally: (key: string, value: string | null) => void;
}

/** The behaviour every backend must give the store. */
export function runDeviceStoreSuite(name: string, makeBackend: () => SuiteBackend) {
  describe(`device store on ${name}`, () => {
    function setup(now = () => 1000) {
      const suiteBackend = makeBackend();
      const store = createDeviceStore(suiteBackend.backend, { now });
      return { ...suiteBackend, store };
    }

    it('reads back a value that was written', () => {
      const { store } = setup();
      expect(store.write('k', { a: [1, 2] }, 1)).toBe(true);
      expect(store.read('k', { version: 1 })).toEqual({ a: [1, 2] });
    });

    it('reads undefined for a key never written', () => {
      const { store } = setup();
      expect(store.read('missing', { version: 1 })).toBeUndefined();
    });

    it('gives the time the value was written', () => {
      const { store } = setup(() => 4242);
      store.write('k', 'x', 1);
      expect(store.readEntry('k', { version: 1 })).toEqual({ value: 'x', savedAt: 4242 });
    });

    it('returns the same object until the stored value changes', () => {
      const { store } = setup();
      store.write('k', { a: 1 }, 1);
      const first = store.readEntry('k', { version: 1 });
      expect(store.readEntry('k', { version: 1 })).toBe(first);
      store.write('k', { a: 2 }, 1);
      expect(store.readEntry('k', { version: 1 })).not.toBe(first);
    });

    it('removes a value', () => {
      const { store } = setup();
      store.write('k', 1, 1);
      store.remove('k');
      expect(store.read('k', { version: 1 })).toBeUndefined();
    });

    it('hands a value saved under an older version to the upgrade', () => {
      const { store } = setup(() => 7);
      store.write('k', { name: 'a' }, 1);
      const upgrade = vi.fn((old: unknown, from: number) => ({ ...(old as object), upgradedFrom: from }));
      expect(store.readEntry('k', { version: 2, upgrade })).toEqual({ value: { name: 'a', upgradedFrom: 1 }, savedAt: 7 });
      expect(upgrade).toHaveBeenCalledWith({ name: 'a' }, 1);
    });

    it('drops a value saved under an older version when no upgrade is given', () => {
      const { store } = setup();
      store.write('k', 'old', 1);
      expect(store.read('k', { version: 2 })).toBeUndefined();
    });

    it('drops the value when the upgrade throws', () => {
      const { store } = setup();
      store.write('k', 'old', 1);
      const upgrade = () => {
        throw new Error('cannot read');
      };
      expect(store.read('k', { version: 2, upgrade })).toBeUndefined();
    });

    it('reads undefined for a value saved under a newer version, and keeps it', () => {
      const { store } = setup();
      store.write('k', 'new', 3);
      expect(store.read('k', { version: 2 })).toBeUndefined();
      expect(store.read('k', { version: 3 })).toBe('new');
    });

    it('reads undefined for stored text that is not a store value', () => {
      const { backend, store } = setup();
      backend.set('bad', 'not json');
      backend.set('odd', '{"x":1}');
      expect(store.read('bad', { version: 1 })).toBeUndefined();
      expect(store.read('odd', { version: 1 })).toBeUndefined();
    });

    it('does not save a value JSON cannot hold, and does not throw', () => {
      const { store } = setup();
      const cycle: Record<string, unknown> = {};
      cycle.self = cycle;
      expect(store.write('k', cycle, 1)).toBe(false);
      expect(store.write('k', undefined, 1)).toBe(true);
      expect(store.read('k', { version: 1 })).toBeUndefined();
    });

    it('tells subscribers of a key about local writes and removals, and not others', () => {
      const { store } = setup();
      const onK = vi.fn();
      const onOther = vi.fn();
      store.subscribe('k', onK);
      store.subscribe('other', onOther);
      store.write('k', 1, 1);
      store.remove('k');
      expect(onK).toHaveBeenCalledTimes(2);
      expect(onOther).not.toHaveBeenCalled();
    });

    it('tells subscribers about a change from another tab, and reads the new value', () => {
      const { store, changeExternally } = setup();
      const onK = vi.fn();
      store.subscribe('k', onK);
      changeExternally('k', JSON.stringify({ v: 1, t: 5, d: 'from other tab' }));
      expect(onK).toHaveBeenCalledTimes(1);
      expect(store.read('k', { version: 1 })).toBe('from other tab');
    });

    it('stops telling a subscriber after it unsubscribes', () => {
      const { store, changeExternally } = setup();
      const onK = vi.fn();
      const stop = store.subscribe('k', onK);
      stop();
      store.write('k', 1, 1);
      changeExternally('k', null);
      expect(onK).not.toHaveBeenCalled();
    });
  });
}
