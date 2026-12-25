import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { card as weatherCard } from '../../cards/weather/card';
import weatherAr from '../../cards/weather/words/ar.json';
import weatherEn from '../../cards/weather/words/en.json';
import type { CardFolder } from '../../platform/cards/types';
import { useCardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { WidgetGallery } from './WidgetGallery';

const folders: CardFolder[] = [{ folder: 'weather', spec: weatherCard, words: { en: weatherEn, ar: weatherAr } }];

function Harness() {
  const settings = useCardSettings(folders, createDeviceStore(createMemoryBackend()), 'en');
  return (
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <WidgetGallery open onOpenChange={() => {}} settings={settings} language="en" t={(key) => key} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('WidgetGallery previews', () => {
  it('makes no fetch when the gallery opens, even for the weather card with no saved answer', async () => {
    const fetcher = vi.fn(() => Promise.reject(new Error('no network in a preview')));
    vi.stubGlobal('fetch', fetcher);
    // jsdom has no layout; a width lets the preview draw the card instead of waiting to be measured.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    render(<Harness />);
    expect(screen.getByTestId('gallery-tile-weather')).toBeTruthy();
    // the card loads lazily; give it time to mount and to start any fetch it would make
    await waitFor(() => expect(screen.getByTestId('gallery-tile-weather').querySelector('[inert] > div')).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fetcher).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
