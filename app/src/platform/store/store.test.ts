import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserBackend } from './createBrowserBackend';
import { createDeviceStore } from './createDeviceStore';
import { createMemoryBackend } from './createMemoryBackend';
import { runDeviceStoreSuite } from './runDeviceStoreSuite';

runDeviceStoreSuite('the memory backend', () => {
  const backend = createMemoryBackend();
  return { backend, changeExternally: backend.changeExternally };
});

runDeviceStoreSuite('the browser backend', () => {
  window.localStorage.clear();
  return {
    backend: createBrowserBackend(),
    changeExternally: (key, value) => {
      const area = window.localStorage;
      if (value === null) area.removeItem(`fnx:${key}`);
      else area.setItem(`fnx:${key}`, value);
      window.dispatchEvent(new StorageEvent('storage', { key: `fnx:${key}`, newValue: value, storageArea: area }));
    },
  };
});

describe('the browser backend', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('keeps keys under the fnx: prefix', () => {
    createDeviceStore(createBrowserBackend()).write('language', 'ar', 1);
    expect(Object.keys(window.localStorage)).toEqual(['fnx:language']);
  });

  it('ignores storage events for keys outside its prefix', () => {
    const listener = vi.fn();
    createBrowserBackend().subscribe(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: 'other:k', storageArea: window.localStorage }));
    expect(listener).not.toHaveBeenCalled();
  });

  it('reports every key changed when another tab clears storage', () => {
    const listener = vi.fn();
    createBrowserBackend().subscribe(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: window.localStorage }));
    expect(listener).toHaveBeenCalledWith(null);
  });

  it("drops this tab's memory copy of a key when another tab saves it, and reads the other tab's value", () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const store = createDeviceStore(createBrowserBackend());
    expect(store.write('k', 'mine', 1)).toBe(false);
    expect(store.write('other', 'kept', 1)).toBe(false);
    setItem.mockRestore();
    const stored = JSON.stringify({ v: 1, t: Date.now() + 10, d: 'theirs' });
    window.localStorage.setItem('fnx:k', stored);
    window.dispatchEvent(new StorageEvent('storage', { key: 'fnx:k', newValue: stored, storageArea: window.localStorage }));
    expect(store.read('k', { version: 1 })).toBe('theirs');
    expect(store.read('other', { version: 1 })).toBe('kept');
  });

  it('drops every memory copy when another tab clears storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const store = createDeviceStore(createBrowserBackend());
    store.write('k', 'mine', 1);
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: window.localStorage }));
    expect(store.read('k', { version: 1 })).toBeUndefined();
  });

  it('keeps the value for the session when storage is full, and does not throw', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const store = createDeviceStore(createBrowserBackend());
    expect(store.write('k', 'v', 1)).toBe(false);
    expect(store.read('k', { version: 1 })).toBe('v');
  });

  it('works for the session when storage is unavailable, and does not throw', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const store = createDeviceStore(createBrowserBackend());
    expect(store.read('k', { version: 1 })).toBeUndefined();
    expect(store.write('k', 'v', 1)).toBe(false);
    expect(store.read('k', { version: 1 })).toBe('v');
    store.remove('k');
    expect(store.read('k', { version: 1 })).toBeUndefined();
  });

  it('reads undefined when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(createDeviceStore(createBrowserBackend()).read('k', { version: 1 })).toBeUndefined();
  });
});
