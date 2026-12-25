import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { BrandSettings } from './BrandSettings';
import { contrast, foregroundFor, hexToRgb, tokensFor, triple } from './brandColour';
import { BRAND_STORE_KEY, BRAND_STORE_VERSION } from './brandIds';
import { BRAND_STYLE_ID, useBrandOverrides } from './useBrandOverrides';

// Vitest empties imported CSS, so the brand file is read from disk.
const fenixBrandCss = readFileSync(createRequire(import.meta.url).resolve('@fenix/ui/brands/fenix.css'), 'utf8');
const newStore = () => createDeviceStore(createMemoryBackend());
const css = () => document.getElementById(BRAND_STYLE_ID)?.textContent ?? null;

afterEach(() => {
  cleanup();
  document.getElementById(BRAND_STYLE_ID)?.remove();
});

describe('the colour as a Fenix token', () => {
  it('writes space-separated channels', () => {
    expect(triple(hexToRgb('#8b1f0f'))).toBe('139 31 15');
    expect(tokensFor('primary', '#8b1f0f').shared.primary).toBe('139 31 15');
  });

  it.each([
    ['#8b1f0f', '255 255 255'],
    ['#1d4ed8', '255 255 255'],
    ['#f0843d', '28 28 28'],
    ['#fde047', '28 28 28'],
    ['#ffffff', '28 28 28'],
    ['#000000', '255 255 255'],
  ])('%s gets the text colour %s', (hex, expected) => {
    expect(triple(foregroundFor(hexToRgb(hex)))).toBe(expected);
  });

  it('keeps the text colour readable on the page in both modes, even for a pale pick', () => {
    const tokens = tokensFor('accent', '#fde047');
    expect(contrast(hexToRgb('#fde047'), [247, 247, 247])).toBeLessThan(4.5);
    const read = (value: string) => value.split(' ').map(Number) as unknown as [number, number, number];
    expect(contrast(read(tokens.lightText), [247, 247, 247])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(read(tokens.darkText), [28, 28, 28])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('useBrandOverrides', () => {
  it('changes nothing when nothing is stored', () => {
    const store = newStore();
    const { result } = renderHook(() => useBrandOverrides({ store }));
    expect(result.current.overrides).toEqual({});
    expect(css()).toBeNull();
  });

  it('stores the pick under look.brand-overrides, version 1', () => {
    const store = newStore();
    const { result } = renderHook(() => useBrandOverrides({ store }));
    act(() => result.current.setColour('primary', '#8B1F0F'));
    expect(BRAND_STORE_KEY).toBe('look.brand-overrides');
    expect(BRAND_STORE_VERSION).toBe(1);
    expect(store.read(BRAND_STORE_KEY, { version: 1 })).toEqual({ primary: '#8b1f0f' });
  });

  it('applies the picked roles as token variables and leaves the others to Fenix', () => {
    const store = newStore();
    const { result } = renderHook(() => useBrandOverrides({ store }));
    act(() => result.current.setColour('primary', '#8b1f0f'));
    act(() => result.current.setColour('accent', '#fde047'));
    const text = css() ?? '';
    expect(text).toContain('--primary: 139 31 15 !important');
    expect(text).toContain('--primary-foreground: 255 255 255 !important');
    expect(text).toContain('--accent-foreground: 28 28 28 !important');
    expect(text).toContain('--primary-text:');
    expect(text).not.toContain('--secondary');
  });

  it('reads a stored value on the next visit and drops what is not a colour', () => {
    const store = newStore();
    store.write(BRAND_STORE_KEY, { primary: '#1d4ed8', secondary: 'red', accent: 5 }, BRAND_STORE_VERSION);
    const { result } = renderHook(() => useBrandOverrides({ store }));
    expect(result.current.overrides).toEqual({ primary: '#1d4ed8' });
    expect(css()).toContain('--primary: 29 78 216 !important');
  });

  it('removes the variables and the stored value on reset', () => {
    const store = newStore();
    const { result } = renderHook(() => useBrandOverrides({ store }));
    act(() => result.current.setColour('secondary', '#1d4ed8'));
    expect(css()).toContain('--secondary: 29 78 216');
    act(() => result.current.reset());
    expect(css()).toBeNull();
    expect(store.read(BRAND_STORE_KEY, { version: 1 })).toBeUndefined();
    expect(result.current.overrides).toEqual({});
  });

  it('leaves the Fenix brand dark values untouched in dark mode, before a pick and after a reset', () => {
    const darkBlock = fenixBrandCss.slice(fenixBrandCss.search(/\.dark\[data-fenix-brand="?fenix"?\]/));
    const body = darkBlock.slice(darkBlock.indexOf('{') + 1, darkBlock.indexOf('}'));
    const expected = Object.fromEntries(
      [...body.matchAll(/(--[\w-]+):\s*([^;]+)(?:;|$)/g)].map(([, name = '', value = '']) => [name, value.trim()]),
    );
    expect(expected['--background']).toBeDefined();

    const sheet = document.createElement('style');
    sheet.textContent = fenixBrandCss;
    document.head.appendChild(sheet);
    document.documentElement.classList.add('dark');
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-fenix-brand', 'fenix');
    document.body.appendChild(wrapper);
    const applied = () =>
      Object.fromEntries(Object.keys(expected).map((name) => [name, getComputedStyle(wrapper).getPropertyValue(name).trim()]));

    try {
      const store = newStore();
      const { result } = renderHook(() => useBrandOverrides({ store }));
      expect(applied()).toEqual(expected);
      act(() => result.current.setColour('primary', '#1d4ed8'));
      act(() => result.current.reset());
      expect(applied()).toEqual(expected);
    } finally {
      sheet.remove();
      wrapper.remove();
      document.documentElement.classList.remove('dark');
    }
  });
});

describe('BrandSettings', () => {
  const view = (language: 'en' | 'ar', store = newStore()) =>
    render(
      <TooltipProvider>
        <BrandSettings language={language} store={store} />
      </TooltipProvider>,
    );

  it('shows the three colours and a Reset to Fenix button that clears a pick', () => {
    const store = newStore();
    store.write(BRAND_STORE_KEY, { primary: '#1d4ed8' }, BRAND_STORE_VERSION);
    view('en', store);
    expect(screen.getByText('Primary colour')).toBeTruthy();
    expect(screen.getByText('Secondary colour')).toBeTruthy();
    expect(screen.getByText('Accent colour')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to Fenix' }));
    expect(store.read(BRAND_STORE_KEY, { version: 1 })).toBeUndefined();
  });

  it('gives the three Change buttons one style and shows each colour as a swatch', () => {
    const { container } = view('en');
    const buttons = ['Primary colour', 'Secondary colour', 'Accent colour'].map((name) => screen.getByRole('button', { name }));
    expect(new Set(buttons.map((button) => button.className)).size).toBe(1);
    expect(container.querySelectorAll('[data-brand-swatch]').length).toBe(3);
  });

  it('speaks Arabic', () => {
    view('ar');
    expect(screen.getByRole('button', { name: 'العودة إلى ألوان فينيكس' })).toBeTruthy();
  });
});
