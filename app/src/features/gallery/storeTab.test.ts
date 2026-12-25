import { describe, expect, it } from 'vitest';
import type { Store, StoreEntry, StoreWidget } from '../../platform/widgets/types';
import { storeTiles } from './storeTab';

const entry = (version: string): StoreEntry => ({
  version,
  file: `w/${version}.js`,
  icon: `w/${version}.svg`,
  sha256: 'a'.repeat(64),
  name: { en: 'Widget', ar: 'أداة' },
  author: 'Fenix',
  sizes: [{ w: 1, h: 1 }],
  outside: [],
});

const widget = (stable: string | null, beta: string): StoreWidget => ({
  id: 'w',
  owner: 'fnx-tech',
  stable: stable ? entry(stable) : null,
  beta: entry(beta),
  versions: [],
});

const store = (widgets: StoreWidget[], withdraw: Store['withdraw'] = []): Store => ({
  storeVersion: 1,
  widgets,
  withdraw,
  collections: [],
});
const filter = { beta: true, collection: '', needle: '', language: 'en' as const };
const keys = (list: Store) => storeTiles(list, filter).map((tile) => tile.key);

describe('storeTiles', () => {
  it('gives no tile to a widget the withdraw list names whole', () => {
    expect(keys(store([widget('1.0.0', '1.1.0')], [{ id: 'w', reason: 'bad' }]))).toEqual([]);
  });

  it('gives no tile to a withdrawn version and keeps the other one', () => {
    expect(keys(store([widget('1.0.0', '1.1.0')], [{ id: 'w', version: '1.1.0', reason: 'bad' }]))).toEqual(['w@1.0.0']);
    expect(keys(store([widget('1.0.0', '1.1.0')], [{ id: 'w', version: '1.0.0', reason: 'bad' }]))).toEqual(['w@1.1.0']);
  });

  it('shows a Beta only when it is newer than the Stable', () => {
    expect(keys(store([widget('1.2.0', '1.1.0')]))).toEqual(['w@1.2.0']);
    expect(keys(store([widget('1.2.0', '1.3.0')]))).toEqual(['w@1.2.0', 'w@1.3.0']);
    expect(keys(store([widget(null, '0.1.0')]))).toEqual(['w@0.1.0']);
  });
});
