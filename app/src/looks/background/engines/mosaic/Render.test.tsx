import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MosaicRender } from './Render';
import { SAMPLE_URLS } from './samples';

const folder = vi.hoisted(() => ({ urls: [] as string[], state: 'loading' }));
vi.mock('../../../../platform/store/useFolderImages', () => ({ useFolderImages: () => folder }));

beforeEach(() => {
  folder.urls = [];
  folder.state = 'loading';
});

afterEach(cleanup);

const props = (value: object) => ({ value, isDark: false, reducedMotion: true }) as unknown as ComponentProps<typeof MosaicRender>;
const page = (value: object) => (
  <DeviceCapabilitiesProvider>
    <MosaicRender {...props(value)} />
  </DeviceCapabilitiesProvider>
);
const shown = (container: HTMLElement) => [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));

describe('the mosaic without a folder', () => {
  it('tiles the page with the sample photos, each at most once', () => {
    const { container } = render(page({ folder: undefined }));
    const urls = shown(container);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((url) => SAMPLE_URLS.includes(url ?? ''))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('never uses the samples once a folder is chosen, even while its pictures are not available', () => {
    const chosen = { folder: { id: 'f', name: 'Pics', count: 2 } };
    const view = render(page(chosen));
    expect(view.container.firstChild).toBeNull();
    folder.urls = ['blob:f/1', 'blob:f/2'];
    folder.state = 'ready';
    view.rerender(page(chosen));
    const urls = shown(view.container);
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((url) => url?.startsWith('blob:f/'))).toBe(true);
  });
});
