import { describe, expect, it } from 'vitest';
import { DEFAULT_WIDGETS_BASE, resolveWidgetsBase } from './base';

describe('resolveWidgetsBase', () => {
  it('keeps the default when nothing is set', () => {
    expect(resolveWidgetsBase({})).toBe(DEFAULT_WIDGETS_BASE);
    expect(resolveWidgetsBase({ VITE_WIDGETS_BASE: '  ' })).toBe(DEFAULT_WIDGETS_BASE);
  });

  it('takes an https address and adds the closing slash', () => {
    expect(resolveWidgetsBase({ VITE_WIDGETS_BASE: 'https://store.example/x' })).toBe('https://store.example/x/');
  });

  it('refuses http without the preview flag', () => {
    expect(() => resolveWidgetsBase({ VITE_WIDGETS_BASE: 'http://192.0.2.1:8792/' })).toThrow('https');
  });

  it('allows http with the preview flag', () => {
    expect(resolveWidgetsBase({ VITE_WIDGETS_BASE: 'http://192.0.2.1:8792/', VITE_WIDGETS_PREVIEW: '1' })).toBe('http://192.0.2.1:8792/');
  });

  it('refuses a value that is not an address, and other schemes even with the flag', () => {
    expect(() => resolveWidgetsBase({ VITE_WIDGETS_BASE: 'nope' })).toThrow('not an address');
    expect(() => resolveWidgetsBase({ VITE_WIDGETS_BASE: 'ftp://a/', VITE_WIDGETS_PREVIEW: '1' })).toThrow('https');
  });
});
