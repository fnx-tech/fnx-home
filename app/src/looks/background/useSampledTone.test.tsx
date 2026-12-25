import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKDROP_TONE_ATTRIBUTE } from '../../platform/cards/useBackdrop';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { BACKGROUND_STORE_KEY, BACKGROUND_STORE_VERSION } from './backgroundStore';
import { toneOfPhase } from './engines/day-night/engine';
import { PageBackground } from './PageBackground';
import { meanLuminance, toneOfLuminance } from './useSampledTone';

// The mosaic's pictures come from a folder on the disk; here, one picture, the same list every time as the real hook keeps it.
const folder = vi.hoisted(() => ({ urls: ['blob:test/1'], state: 'ready' }));
vi.mock('../../platform/store/useFolderImages', () => ({ useFolderImages: () => folder }));
/** The grey every pixel the stub canvas returns: 0 black, 255 white. */
let grey = 0;
const tone = () => document.documentElement.getAttribute(BACKDROP_TONE_ATTRIBUTE);
const newStore = () => createDeviceStore(createMemoryBackend());
const withEngine = (engine: string, value: unknown) => {
  const store = newStore();
  store.write(
    BACKGROUND_STORE_KEY,
    { engine, settings: { [engine]: { version: engine === 'mosaic' ? 2 : 1, value } } },
    BACKGROUND_STORE_VERSION,
  );
  store.write('look.mode', { mode: 'manual', manual: 'light', darkAt: '18:00', lightAt: '06:00' }, 2);
  return store;
};

beforeEach(() => {
  // jsdom draws nothing; the stub canvas returns pixels of one grey.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        drawImage() {},
        fillRect() {},
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(grey) }),
      }) as unknown as CanvasRenderingContext2D,
  );
  Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 64 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the tone of a luminance', () => {
  it('reads black as dark and white as light, splitting at 0.179', () => {
    expect(meanLuminance(new Uint8ClampedArray(16).fill(0))).toBe(0);
    expect(meanLuminance(new Uint8ClampedArray(16).fill(255))).toBeCloseTo(1);
    expect(toneOfLuminance(0.17)).toBe('dark');
    expect(toneOfLuminance(0.18)).toBe('light');
  });

  it('gives the day-night scenes light by day and dark from dusk to dawn', () => {
    expect(toneOfPhase('day')).toBe('light');
    for (const phase of ['dawn', 'dusk', 'night'] as const) expect(toneOfPhase(phase)).toBe('dark');
  });
});

describe('PageBackground publishes the tone', () => {
  it('of the day-night scene from its phase, with nothing measured', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 21, 1, 0));
    grey = 255;
    const night = render(<PageBackground store={withEngine('day-night', { scene: 'garden' })} />);
    await waitFor(() => expect(tone()).toBe('dark'));
    night.unmount();
    vi.setSystemTime(new Date(2026, 5, 21, 12, 0));
    grey = 0;
    render(<PageBackground store={withEngine('day-night', { scene: 'garden' })} />);
    await waitFor(() => expect(tone()).toBe('light'));
  });

  it('of a picture, measured once it has loaded', async () => {
    grey = 20;
    const { container } = render(
      <PageBackground store={withEngine('static', { pictures: [{ id: 'p', light: { url: 'https://example.com/night.jpg' } }] })} />,
    );
    const image = container.querySelector('img');
    if (!image) throw new Error('no picture');
    fireEvent.load(image);
    await waitFor(() => expect(tone()).toBe('dark'));
  });

  it('of a video, measured from its frame once it is ready', async () => {
    grey = 240;
    const { container } = render(<PageBackground store={withEngine('video', { videos: [], current: 'motionbgs:night-sky' })} />);
    const video = container.querySelector('video');
    if (!video) throw new Error('no video');
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => 2 });
    act(() => {
      video.dispatchEvent(new Event('loadeddata'));
    });
    await waitFor(() => expect(tone()).toBe('light'));
  });

  it("of a mosaic, from its tiles' pictures and fills", async () => {
    grey = 10;
    // The mosaic sizes its tiles from the screen.
    render(
      <DeviceCapabilitiesProvider>
        <PageBackground
          store={withEngine('mosaic', {
            folder: { id: 'f', name: 'f', count: 1 },
            ratio: '4:3',
            size: 120,
            interval: '1m',
            grayscale: false,
          })}
        />
      </DeviceCapabilitiesProvider>,
    );
    await waitFor(() => expect(tone()).toBe('dark'));
  });

  it('and takes it back when the background goes', async () => {
    const { unmount } = render(<PageBackground store={withEngine('day-night', { scene: 'garden' })} />);
    await waitFor(() => expect(tone()).not.toBeNull());
    unmount();
    expect(tone()).toBeNull();
  });
});
