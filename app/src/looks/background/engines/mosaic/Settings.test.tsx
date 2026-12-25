import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { engineWords } from '../../backgroundEngines';
import type { MosaicValue } from './mosaicValue';
import { MosaicSettings } from './Settings';
import { SAMPLE_CREDITS } from './samples';

afterEach(cleanup);

function settings(value: Partial<MosaicValue>) {
  render(
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <MosaicSettings value={value as MosaicValue} onChange={vi.fn(() => true)} t={engineWords('mosaic', 'en')} language="en" />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>,
  );
}

describe('the mosaic settings', () => {
  it('says the samples are shown, and lists their photographers as links, only without a folder', () => {
    settings({ folder: undefined });
    expect(screen.getByTestId('samples-note')).toHaveTextContent('Showing sample photos from Unsplash until you choose a folder.');
    fireEvent.click(screen.getByRole('button', { name: 'Photo credits' }));
    const links = screen.getByTestId('samples-credits').querySelectorAll('a');
    expect(links).toHaveLength(SAMPLE_CREDITS.length);
    expect(links[0]).toHaveAttribute('href', SAMPLE_CREDITS[0]?.page);
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noreferrer noopener');
    cleanup();
    settings({ folder: { id: 'f', name: 'Pics', count: 3 } });
    expect(screen.queryByTestId('samples-note')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Photo credits' })).toBeNull();
  });
});
