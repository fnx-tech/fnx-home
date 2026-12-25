import { FENIX_STYLE_IDS, getFenixStyle, listFenixLooks } from '@fenix/ui';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { StyleSettings } from './StyleSettings';
import { DEFAULT_STYLE, isStyleId, STYLE_STORE_KEY, STYLE_STORE_VERSION } from './styleIds';
import { loadStoredStyle, useStyleChoice } from './useStyleChoice';

const newStore = () => createDeviceStore(createMemoryBackend());

/** Names for the test: the id itself, so a missing word shows. */
const t = (key: string) => key;

beforeAll(() => {
  // jsdom lacks what Radix Select asks of the pointer and the scroll.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(cleanup);

describe('the stored style', () => {
  it('is soft when nothing is stored', () => {
    const { result } = renderHook(() => useStyleChoice({ store: newStore() }));
    expect(DEFAULT_STYLE).toBe('soft');
    expect(result.current.picked).toBe('soft');
  });

  it('is soft when what is stored is not a Fenix style', () => {
    const store = newStore();
    store.write(STYLE_STORE_KEY, 'not-a-style', STYLE_STORE_VERSION);
    const { result } = renderHook(() => useStyleChoice({ store }));
    expect(result.current.picked).toBe('soft');
  });

  it('is kept at look.style under version 1', () => {
    const store = newStore();
    const { result } = renderHook(() => useStyleChoice({ store }));
    act(() => result.current.setStyle('glass'));
    expect(STYLE_STORE_KEY).toBe('look.style');
    expect(STYLE_STORE_VERSION).toBe(1);
    expect(store.read(STYLE_STORE_KEY, { version: 1 })).toBe('glass');
    expect(result.current.picked).toBe('glass');
  });

  it('is read back from the store', () => {
    const store = newStore();
    store.write(STYLE_STORE_KEY, 'pixel', STYLE_STORE_VERSION);
    const { result } = renderHook(() => useStyleChoice({ store }));
    expect(result.current.picked).toBe('pixel');
  });
});

describe('loading the picked style', () => {
  it('registers the picked style and, once it is in, returns it for the provider', async () => {
    const store = newStore();
    store.write(STYLE_STORE_KEY, 'brutalism', STYLE_STORE_VERSION);
    const { result } = renderHook(() => useStyleChoice({ store }));
    await waitFor(() => expect(getFenixStyle('brutalism')).toBeDefined());
    await waitFor(() => expect(result.current.style).toBe('brutalism'));
  });

  it('keeps the previous style until the new one is in', async () => {
    const store = newStore();
    const { result } = renderHook(() => useStyleChoice({ store }));
    await waitFor(() => expect(getFenixStyle('soft')).toBeDefined());
    await waitFor(() => expect(result.current.style).toBe('soft'));
    act(() => result.current.setStyle('terminal'));
    expect(result.current.picked).toBe('terminal');
    expect(result.current.style).toBe('soft');
    await waitFor(() => expect(result.current.style).toBe('terminal'));
  });

  it('can be started before the first render from the stored value', async () => {
    const store = newStore();
    store.write(STYLE_STORE_KEY, 'eink', STYLE_STORE_VERSION);
    await loadStoredStyle(store);
    expect(getFenixStyle('eink')).toBeDefined();
    const { result } = renderHook(() => useStyleChoice({ store }));
    expect(result.current.style).toBe('eink');
  });
});

describe('StyleSettings', () => {
  it('shows the picked style on the closed select', () => {
    render(<StyleSettings value="soft" onChange={() => {}} t={t} />);
    expect(screen.getByRole('combobox', { name: 'settings.style' })).toHaveTextContent('style.soft');
  });

  it('lists the styles of each family in Fenix order, whatever order they were registered in', async () => {
    render(<StyleSettings value="soft" onChange={() => {}} t={t} />);
    await waitFor(() => expect(listFenixLooks('style')).toHaveLength(FENIX_STYLE_IDS.length));
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(FENIX_STYLE_IDS.length));
    const shown = screen.getAllByRole('option').map((option) => String(option.textContent).replace('style.', ''));
    for (const family of new Set(listFenixLooks('style').map((style) => style.family))) {
      const inFamily = new Set(
        listFenixLooks('style')
          .filter((style) => style.family === family)
          .map((style) => style.id),
      );
      const order = shown.filter((id) => (inFamily as Set<string>).has(id)).map((id) => (FENIX_STYLE_IDS as readonly string[]).indexOf(id));
      expect(order).toEqual(order.toSorted((x, y) => x - y));
    }
  });

  it('lists every Fenix style, grouped by family, and reports the pick', async () => {
    const onChange = vi.fn();
    render(<StyleSettings value="soft" onChange={onChange} t={t} />);
    await waitFor(() => expect(listFenixLooks('style')).toHaveLength(FENIX_STYLE_IDS.length));
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(FENIX_STYLE_IDS.length));
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent).sort()).toEqual(FENIX_STYLE_IDS.map((id) => `style.${id}`).sort());
    for (const family of new Set(listFenixLooks('style').map((style) => style.family))) {
      expect(screen.getByText(`style.family.${family.toLowerCase()}`)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('option', { name: 'style.glass' }));
    expect(onChange).toHaveBeenCalledWith('glass');
  });

  it('recognises exactly the ids Fenix has', () => {
    expect(FENIX_STYLE_IDS.every(isStyleId)).toBe(true);
    expect(isStyleId('masar')).toBe(false);
  });
});
