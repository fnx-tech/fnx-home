import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { StyleSettings } from './StyleSettings';
import { STYLE_STORE_KEY, STYLE_STORE_VERSION } from './styleIds';
import { useStyleChoice } from './useStyleChoice';

// Offline: the look entries load, the CSS of every style except soft does not.
vi.mock('./styleLoaders', () => ({
  STYLE_LOADERS: new Proxy({}, { get: (_target, id) => () => (id === 'soft' ? Promise.resolve() : Promise.reject(new Error('offline'))) }),
  STYLE_LOOK_LOADERS: new Proxy({}, { get: () => () => Promise.reject(new Error('offline')) }),
}));

const t = (key: string) => key;

afterEach(cleanup);

describe('a style that cannot load', () => {
  it('keeps the previous style, puts the pick back and says so in the picker', async () => {
    const store = createDeviceStore(createMemoryBackend());
    const { result } = renderHook(() => useStyleChoice({ store }));
    await waitFor(() => expect(result.current.style).toBe('soft'));
    render(<StyleSettings value={result.current.picked} onChange={() => {}} t={t} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    act(() => result.current.setStyle('terminal'));
    expect(await screen.findByText('settings.style-failed')).toBeInTheDocument();
    expect(result.current.style).toBe('soft');
    await waitFor(() => expect(store.read(STYLE_STORE_KEY, { version: STYLE_STORE_VERSION })).toBe('soft'));
  });
});
