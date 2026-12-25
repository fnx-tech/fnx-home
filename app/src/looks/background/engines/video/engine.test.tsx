import { TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engineWords } from '../../backgroundEngines';
import { engine, type VideoValue } from './engine';
import { LISTED_VIDEOS, VIDEO_OUTSIDE } from './motionbgs';

vi.mock('../../../../platform/store/fileArea', () => ({ getFileUrl: vi.fn(async () => 'blob:test/1') }));

beforeEach(() => {
  URL.revokeObjectURL = vi.fn();
  // Radix sliders measure themselves.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const value = { current: 'v', videos: [{ id: 'v', file: 'f' }] };
const draw = (reducedMotion: boolean) => {
  const { Render } = engine;
  return render(<Render value={value} isDark={false} reducedMotion={reducedMotion} />).container;
};

describe('the video engine', () => {
  it('draws a muted, looping, inline video that autoplays (browsers refuse autoplay with sound)', async () => {
    const page = draw(false);
    await waitFor(() => expect(page.querySelector('video')).not.toBeNull());
    const video = page.querySelector('video') as HTMLVideoElement;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.autoplay).toBe(true);
  });

  it('with reduced motion keeps the video still on its first frame: it does not autoplay', async () => {
    const page = draw(true);
    await waitFor(() => expect(page.querySelector('video')).not.toBeNull());
    expect((page.querySelector('video') as HTMLVideoElement).autoplay).toBe(false);
  });
});

const [first, second] = LISTED_VIDEOS as [(typeof LISTED_VIDEOS)[number], (typeof LISTED_VIDEOS)[number]];

async function settings(value: VideoValue, onChange = vi.fn(() => true), onUse?: () => void) {
  const { Settings } = engine;
  render(
    <TooltipProvider>
      <Suspense fallback={<div data-testid="settings-loading" />}>
        <Settings value={value} onChange={onChange} onUse={onUse} t={engineWords('video', 'en')} language="en" />
      </Suspense>
    </TooltipProvider>,
  );
  // Settings load when the dialog opens, so they arrive after the first render.
  await waitFor(() => expect(screen.queryByTestId('settings-loading')).toBeNull(), { timeout: 5000 });
  return onChange;
}

describe('the listed motionbgs.com videos', () => {
  it('lists 8 to 12 videos, each with a title in both languages, https addresses on motionbgs.com and a size', () => {
    expect(LISTED_VIDEOS.length).toBeGreaterThanOrEqual(8);
    expect(LISTED_VIDEOS.length).toBeLessThanOrEqual(12);
    expect(new Set(LISTED_VIDEOS.map((item) => item.id)).size).toBe(LISTED_VIDEOS.length);
    for (const item of LISTED_VIDEOS) {
      expect(item.title.en.trim()).not.toBe('');
      expect(item.title.ar.trim()).not.toBe('');
      for (const address of [item.page, item.video, item.poster]) expect(new URL(address).origin).toBe('https://motionbgs.com');
      expect(item.video).toMatch(/\.mp4$/);
      expect(item.bytes).toBeGreaterThan(0);
    }
    expect(VIDEO_OUTSIDE).toHaveLength(1);
    expect(VIDEO_OUTSIDE[0].when).toMatch(/picks or uses a listed video/);
  });

  it('has no light and dark variants: one video whatever the colour mode', () => {
    expect(engine.usesColourMode).toBe(false);
    const { Render } = engine;
    const value = { current: first.id, videos: [] };
    const light = render(<Render value={value} isDark={false} reducedMotion={false} />).container;
    const dark = render(<Render value={value} isDark reducedMotion={false} />).container;
    expect(light.querySelector('video')).toHaveAttribute('src', first.video);
    expect(dark.querySelector('video')).toHaveAttribute('src', first.video);
  });

  it('plays a listed video in use straight from motionbgs.com, and keeps it still with reduced motion', () => {
    const { Render } = engine;
    const value = { current: first.id, videos: [] };
    expect(engine.isEmpty?.(value)).toBe(false);
    const moving = render(<Render value={value} isDark={false} reducedMotion={false} />).container.querySelector(
      'video',
    ) as HTMLVideoElement;
    expect(moving.autoplay).toBe(true);
    cleanup();
    const still = render(<Render value={value} isDark={false} reducedMotion />).container.querySelector('video') as HTMLVideoElement;
    expect(still.autoplay).toBe(false);
    expect(still).toHaveAttribute('poster', first.poster);
  });

  it('the picker shows a poster tile per listed video, next to the file pick', async () => {
    await settings({ videos: [] });
    for (const item of LISTED_VIDEOS) {
      const tile = screen.getByTestId(`listed-${item.id}`);
      expect(tile.querySelector('img')).toHaveAttribute('src', item.poster);
      expect(within(tile).getByText(item.title.en)).toBeInTheDocument();
    }
    expect(screen.getByText('Pick the downloaded video')).toBeInTheDocument();
    expect(screen.queryByTestId('listed-preview')).toBeNull();
  });

  it('a tile opens its preview: the timeline slider seeks the video, Use saves it, Download leads to its page', async () => {
    const onChange = await settings({ videos: [] });
    fireEvent.click(screen.getByTestId(`listed-${second.id}`));
    const panel = screen.getByTestId('listed-preview');
    const video = panel.querySelector('video') as HTMLVideoElement;
    expect(video).toHaveAttribute('src', second.video);
    const seeks: number[] = [];
    Object.defineProperty(video, 'duration', { configurable: true, value: 20 });
    Object.defineProperty(video, 'currentTime', { configurable: true, get: () => seeks.at(-1) ?? 0, set: (at: number) => seeks.push(at) });
    fireEvent.loadedMetadata(video);
    const slider = within(panel).getByRole('slider', { name: 'Timeline' });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(seeks).toEqual([20]);
    expect(slider).toHaveAttribute('aria-valuenow', '20');
    expect(within(panel).getByRole('link', { name: 'Download' })).toHaveAttribute('href', second.page);
    expect(within(panel).getByRole('link', { name: 'Download' })).toHaveAttribute('target', '_blank');
    fireEvent.click(within(panel).getByRole('button', { name: 'Use as background' }));
    expect(onChange).toHaveBeenCalledWith({ videos: [], current: second.id });
  });

  it('"Use as background" saves the clip and then makes video the page background; an engine already in use is not asked again', async () => {
    const order: string[] = [];
    const onChange = vi.fn(() => {
      order.push('change');
      return true;
    });
    await settings({ videos: [] }, onChange, () => order.push('use'));
    fireEvent.click(screen.getByTestId(`listed-${second.id}`));
    fireEvent.click(within(screen.getByTestId('listed-preview')).getByRole('button', { name: 'Use as background' }));
    expect(order).toEqual(['change', 'use']);
    cleanup();
    const refused = vi.fn(() => false);
    const used = vi.fn();
    await settings({ videos: [] }, refused, used);
    fireEvent.click(screen.getByTestId(`listed-${second.id}`));
    fireEvent.click(within(screen.getByTestId('listed-preview')).getByRole('button', { name: 'Use as background' }));
    expect(used).not.toHaveBeenCalled();
  });

  it('credits motionbgs.com when a listed video is in use, and not otherwise', async () => {
    await settings({ videos: [] });
    expect(screen.queryByTestId('motionbgs-credit')).toBeNull();
    cleanup();
    await settings({ current: first.id, videos: [{ id: 'v', file: 'f' }] });
    const credit = screen.getByTestId('motionbgs-credit');
    expect(credit).toHaveTextContent('Video: motionbgs.com');
    expect(credit).toHaveAttribute('href', first.page);
    expect(screen.getByTestId(`listed-${first.id}`)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('video-v')).toHaveAttribute('aria-pressed', 'false');
  });

  it('says nothing is chosen yet when there is no listed and no own video, and not otherwise', async () => {
    await settings({ videos: [] });
    expect(screen.getByTestId('nothing-added')).toHaveTextContent('default sky');
    cleanup();
    await settings({ current: first.id, videos: [] });
    expect(screen.queryByTestId('nothing-added')).toBeNull();
    cleanup();
    await settings({ current: 'v', videos: [{ id: 'v', file: 'f' }] });
    expect(screen.queryByTestId('nothing-added')).toBeNull();
  });
});
