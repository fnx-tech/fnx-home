import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT } from '../home/defaultLayout';
import { isArranged } from './arranged';

describe('isArranged', () => {
  it('is false for nothing saved and for the default layout, whatever the order of its keys', () => {
    expect(isArranged(undefined)).toBe(false);
    expect(isArranged(DEFAULT_LAYOUT)).toBe(false);
    expect(isArranged(JSON.parse(JSON.stringify({ byWidth: {}, base: DEFAULT_LAYOUT.base, version: 1 })))).toBe(false);
  });

  it('is true once a card was taken off the layout', () => {
    expect(isArranged({ ...DEFAULT_LAYOUT, base: DEFAULT_LAYOUT.base.slice(1) })).toBe(true);
  });

  it('is false for a stored value that is not a layout', () => {
    expect(isArranged({ nonsense: true } as never)).toBe(false);
  });
});
