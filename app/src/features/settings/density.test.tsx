import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { DEFAULT_DENSITY, DENSITY_KEY, DENSITY_VERSION, type GridDensity, gridSteps, isGridDensity } from './gridDensity';
import { LayoutSettings } from './LayoutSettings';

const words: Record<string, string> = {
  'layout.gap': 'Space between squares',
  'layout.size': 'Square size',
  'layout.reset': 'Reset',
  'layout.px': 'px',
};
const t = (key: string) => words[key] ?? key;
const newStore = () => createDeviceStore(createMemoryBackend());
const stored = (store: ReturnType<typeof newStore>) => store.read<GridDensity>(DENSITY_KEY, { version: DENSITY_VERSION });

// jsdom has no ResizeObserver, which the slider reads
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the defaults', () => {
  it('are 4 px between squares and a 64 px square, which is 16 of Fenix spacing steps', () => {
    expect(DEFAULT_DENSITY).toEqual({ gap: 4, size: 64 });
    expect(gridSteps(DEFAULT_DENSITY, 1280)).toEqual({ gap: 1, cellSize: 16 });
  });

  it('give a phone 6 columns: 6 squares and 7 gaps fit a 390 px screen', () => {
    const { gap, cellSize } = gridSteps(DEFAULT_DENSITY, 390);
    expect((6 * cellSize + 7 * gap) * 4).toBeLessThanOrEqual(390);
  });

  it('shrink the square on a narrow screen, never under 32 px, and never grow it past the chosen size', () => {
    expect(gridSteps({ gap: 24, size: 80 }, 320).cellSize).toBe(8);
    expect(gridSteps({ gap: 0, size: 40 }, 4000).cellSize).toBe(10);
  });

  it('accept values inside the ranges only', () => {
    expect(isGridDensity({ gap: 0, size: 40 })).toBe(true);
    expect(isGridDensity({ gap: 24, size: 80 })).toBe(true);
    expect(isGridDensity({ gap: 25, size: 64 })).toBe(false);
    expect(isGridDensity({ gap: 4, size: 39 })).toBe(false);
    expect(isGridDensity({ gap: '4', size: 64 })).toBe(false);
    expect(isGridDensity(null)).toBe(false);
  });
});

describe('LayoutSettings', () => {
  it('shows the defaults with the Reset button disabled', () => {
    render(<LayoutSettings t={t} store={newStore()} />);
    expect(screen.getByRole('slider', { name: 'Space between squares' })).toHaveAttribute('aria-valuenow', '4');
    expect(screen.getByRole('slider', { name: 'Square size' })).toHaveAttribute('aria-valuenow', '64');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('saves each slider as it moves, keeping the other, and reads them back', () => {
    const store = newStore();
    const { unmount } = render(<LayoutSettings t={t} store={store} />);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Space between squares' }), { key: 'ArrowRight' });
    expect(stored(store)).toEqual({ gap: 5, size: 64 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Square size' }), { key: 'ArrowLeft' });
    expect(stored(store)).toEqual({ gap: 5, size: 60 });
    unmount();

    render(<LayoutSettings t={t} store={store} />);
    expect(screen.getByRole('slider', { name: 'Space between squares' })).toHaveAttribute('aria-valuenow', '5');
    expect(screen.getByRole('slider', { name: 'Square size' })).toHaveAttribute('aria-valuenow', '60');
  });

  it('Reset removes the saved value and brings the defaults back', () => {
    const store = newStore();
    store.write(DENSITY_KEY, { gap: 12, size: 72 }, DENSITY_VERSION);
    render(<LayoutSettings t={t} store={store} />);
    expect(screen.getByRole('slider', { name: 'Square size' })).toHaveAttribute('aria-valuenow', '72');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(stored(store)).toBeUndefined();
    expect(screen.getByRole('slider', { name: 'Square size' })).toHaveAttribute('aria-valuenow', '64');
    expect(screen.getByRole('slider', { name: 'Space between squares' })).toHaveAttribute('aria-valuenow', '4');
  });

  it('falls back to the defaults for a stored value out of range', () => {
    const store = newStore();
    store.write(DENSITY_KEY, { gap: 99, size: 52 }, DENSITY_VERSION);
    render(<LayoutSettings t={t} store={store} />);
    expect(screen.getByRole('slider', { name: 'Space between squares' })).toHaveAttribute('aria-valuenow', '4');
  });
});
