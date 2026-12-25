import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SlideshowRender } from './Render';

const folder = vi.hoisted(() => ({ urls: ['blob:a/1'] as string[], state: 'ready' }));
vi.mock('../../../../platform/store/useFolderImages', () => ({ useFolderImages: () => folder }));

const decoded: string[] = [];

beforeEach(() => {
  decoded.length = 0;
  folder.urls = ['blob:a/1'];
  // jsdom has no `decode`.
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value(this: HTMLImageElement) {
      decoded.push(this.src);
      return Promise.resolve();
    },
  });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
});

describe('the slideshow', () => {
  it('forgets the decoded pictures of the former folder when the list changes', async () => {
    const props = { value: { folder: { id: 'a' } }, reducedMotion: true } as unknown as ComponentProps<typeof SlideshowRender>;
    const view = render(<SlideshowRender {...props} />);
    await waitFor(() => expect(decoded).toContain('blob:a/1'));

    folder.urls = ['blob:b/1'];
    view.rerender(<SlideshowRender {...props} />);
    await waitFor(() => expect(decoded).toContain('blob:b/1'));

    folder.urls = ['blob:a/1'];
    view.rerender(<SlideshowRender {...props} />);
    await waitFor(() => expect(decoded.filter((url) => url === 'blob:a/1')).toHaveLength(2));
  });

  it('shows the picture of a slot whose first attempt was stopped while it was still decoding', async () => {
    let finish: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => pending });
    const hidden = (state: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const props = { value: { folder: { id: 'a' }, interval: '1d' }, reducedMotion: true } as unknown as ComponentProps<
      typeof SlideshowRender
    >;
    try {
      const view = render(<SlideshowRender {...props} />);
      act(() => hidden('hidden'));
      act(() => hidden('visible'));
      await act(async () => {
        finish();
        await pending;
      });
      await waitFor(() => expect(view.container.querySelector('img')?.getAttribute('src')).toBe('blob:a/1'));
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });
});
