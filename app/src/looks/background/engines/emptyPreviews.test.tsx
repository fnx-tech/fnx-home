import { FenixAppProvider } from '@fenix/ui';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StaticPreview } from './static/Preview';
import { VideoPreview } from './video/Preview';

afterEach(cleanup);

const inProvider = (ui: React.ReactNode) => (
  <FenixAppProvider brand="fenix" style="soft">
    {ui}
  </FenixAppProvider>
);

describe('the previews of an engine with nothing chosen', () => {
  it('Picture shows the default sky, as the page does', () => {
    const { container } = render(inProvider(<StaticPreview value={{ pictures: [] }} isDark={false} />));
    expect(container.firstElementChild).not.toBeNull();
    expect(container.querySelector('img, video')).toBeNull();
  });

  it('Video shows the default sky, not an empty box', () => {
    const { container } = render(inProvider(<VideoPreview value={{ videos: [] }} isDark={false} />));
    expect(container.firstElementChild).not.toBeNull();
    expect(container.querySelector('video')).toBeNull();
  });
});
