import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AboutSettings } from '../about/AboutSettings';
import { SettingsSheet, type SettingsSheetLabels } from './SettingsSheet';

const labels: SettingsSheetLabels = {
  title: 'Settings',
  language: 'Language',
  background: 'Background',
  style: 'Style',
  brand: 'Brand',
  mode: 'Mode',
  layout: 'Layout',
  close: 'Close',
};

function sheet(open = true, onOpenChange: (open: boolean) => void = () => {}, direction?: 'ltr' | 'rtl') {
  return (
    <DeviceCapabilitiesProvider>
      <SettingsSheet
        open={open}
        onOpenChange={onOpenChange}
        labels={labels}
        direction={direction}
        language={<p>language part</p>}
        background={<p>background part</p>}
        style={<p>style part</p>}
        brand={<p>brand part</p>}
        mode={<p>mode part</p>}
        layout={<p>layout part</p>}
      />
    </DeviceCapabilitiesProvider>
  );
}

/** The screen width Fenix's device capabilities read; jsdom's default is a laptop. */
function screenOf(width: number) {
  vi.stubGlobal('innerWidth', width);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SettingsSheet', () => {
  it('starts the language control at the start edge, not stretched across the sheet', () => {
    render(sheet());
    expect(screen.getByText('language part').parentElement).toHaveClass('flex', 'justify-start');
  });

  it('is titled Settings', () => {
    render(sheet());
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
  });

  it('draws nothing while closed', () => {
    render(sheet(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('draws the six parts in order, each under its heading', () => {
    render(sheet());
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings).toEqual(['Settings', 'Language', 'Background', 'Style', 'Brand', 'Mode', 'Layout']);
    for (const part of ['language', 'background', 'style', 'brand', 'mode', 'layout']) {
      expect(screen.getByText(`${part} part`)).toBeInTheDocument();
    }
    const text = screen.getByRole('dialog').textContent ?? '';
    const places = ['language part', 'background part', 'style part', 'brand part', 'mode part', 'layout part'].map((part) =>
      text.indexOf(part),
    );
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it('draws a backup part last, only when it is given with its heading', () => {
    render(
      <DeviceCapabilitiesProvider>
        <SettingsSheet
          open
          onOpenChange={() => {}}
          labels={{ ...labels, backup: 'Backup' }}
          language={null}
          background={null}
          style={null}
          brand={null}
          mode={null}
          layout={null}
          backup={<p>backup part</p>}
        />
      </DeviceCapabilitiesProvider>,
    );
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings.at(-1)).toBe('Backup');
    expect(screen.getByText('backup part')).toBeInTheDocument();
  });

  it('has no region that repeats a visible heading', () => {
    render(sheet());
    expect(screen.queryAllByRole('region')).toHaveLength(0);
  });

  it('puts a separator between sections and none outside them', () => {
    render(sheet());
    // Fenix's Separator is decorative, so it has no role; Radix marks its orientation.
    expect(screen.getByRole('dialog').querySelectorAll('[data-orientation="horizontal"]')).toHaveLength(5);
  });

  it('asks to close from the close button', () => {
    const onOpenChange = vi.fn();
    render(sheet(true, onOpenChange));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('opens from the bottom on a phone', () => {
    screenOf(390);
    render(sheet());
    expect(screen.getByRole('dialog').className).toMatch(/bottom-0/);
  });

  it('opens from the end edge on a laptop, which Fenix flips to the left in Arabic', async () => {
    screenOf(1280);
    const { unmount } = render(sheet(true, () => {}, 'ltr'));
    // The device capabilities read the width one tick after the first draw.
    await waitFor(() => expect(screen.getByRole('dialog').className).toMatch(/end-0/));
    expect(screen.getByRole('dialog')).toHaveAttribute('dir', 'ltr');
    unmount();
    render(sheet(true, () => {}, 'rtl'));
    await waitFor(() => expect(screen.getByRole('dialog').className).toMatch(/end-0/));
    expect(screen.getByRole('dialog')).toHaveAttribute('dir', 'rtl');
  });

  it('draws the About section last, with the link that opens the About page, when it is given', () => {
    render(
      <DeviceCapabilitiesProvider>
        <SettingsSheet
          open
          onOpenChange={() => {}}
          labels={{ ...labels, about: 'About' }}
          language={<p>language part</p>}
          background={<p>background part</p>}
          style={<p>style part</p>}
          brand={<p>brand part</p>}
          mode={<p>mode part</p>}
          layout={<p>layout part</p>}
          about={<AboutSettings language="en" />}
        />
      </DeviceCapabilitiesProvider>,
    );
    const headings = screen.getAllByRole('heading').map((heading) => heading.textContent);
    expect(headings.at(-1)).toBe('About');
    expect(screen.getByRole('link', { name: 'About fnx.tools' })).toHaveAttribute('href', '/about');
  });

  it('draws no About section when it is not given', () => {
    render(sheet());
    expect(screen.queryByRole('heading', { name: 'About' })).toBeNull();
  });
});
