import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ar from '../../words/ar.json';
import en from '../../words/en.json';
import { languageCatalog } from '../language/words';
import { LoadBoundary, lazyScreen } from './LoadBoundary';

const shell = (children: ReactNode) => (
  <FenixAppProvider brand="fenix" style="soft">
    <DeviceCapabilitiesProvider>
      <TooltipProvider>{children}</TooltipProvider>
    </DeviceCapabilitiesProvider>
  </FenixAppProvider>
);

/** A screen whose file fails to load while `state.failing` is set; `state.asked` counts the requests for the file. */
function flaky() {
  const state = { asked: 0, failing: true };
  const Screen = lazyScreen(async () => {
    state.asked += 1;
    if (state.failing) throw new Error('Failed to fetch dynamically imported module');
    return () => <p>the screen</p>;
  });
  return { Screen, state };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LoadBoundary', () => {
  it('shows the message in place of a screen that did not load, keeps the page around it, and loads the file again on Retry', async () => {
    const { Screen, state } = flaky();
    render(
      shell(
        <>
          <p>the page around</p>
          <LoadBoundary language="en">
            <Suspense fallback={null}>
              <Screen />
            </Suspense>
          </LoadBoundary>
        </>,
      ),
    );
    expect(await screen.findByText(en['load.failed'])).toBeInTheDocument();
    expect(screen.getByText('the page around')).toBeInTheDocument();
    const askedBefore = state.asked;
    state.failing = false;
    fireEvent.click(screen.getByRole('button', { name: en['widget.retry'] }));
    expect(await screen.findByText('the screen')).toBeInTheDocument();
    expect(screen.queryByText(en['load.failed'])).toBeNull();
    expect(state.asked).toBeGreaterThan(askedBefore);
  });

  it('keeps showing the message when the file fails again', async () => {
    const { Screen, state } = flaky();
    render(
      shell(
        <LoadBoundary language="en">
          <Suspense fallback={null}>
            <Screen />
          </Suspense>
        </LoadBoundary>,
      ),
    );
    await screen.findByText(en['load.failed']);
    const askedBefore = state.asked;
    fireEvent.click(screen.getByRole('button', { name: en['widget.retry'] }));
    expect(await screen.findByText(en['load.failed'])).toBeInTheDocument();
    expect(state.asked).toBeGreaterThan(askedBefore);
    state.failing = false;
    fireEvent.click(screen.getByRole('button', { name: en['widget.retry'] }));
    expect(await screen.findByText('the screen')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    await languageCatalog.load('ar');
    const { Screen } = flaky();
    render(
      shell(
        <LoadBoundary language="ar">
          <Suspense fallback={null}>
            <Screen />
          </Suspense>
        </LoadBoundary>,
      ),
    );
    expect(await screen.findByText('تعذّر تحميل هذا الجزء.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ar['widget.retry'] })).toBeInTheDocument();
  });

  it('shows a sheet or dialog that did not load in a dialog with Close, only while it is open, and Retry loads it', async () => {
    const { Screen, state } = flaky();
    const onClose = vi.fn();
    const view = (open: boolean) =>
      shell(
        <>
          <p>the page around</p>
          <LoadBoundary language="en" open={open} onClose={onClose}>
            <Suspense fallback={null}>
              <Screen />
            </Suspense>
          </LoadBoundary>
        </>,
      );
    const { rerender } = render(view(true));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(en['load.failed']);
    expect(screen.getByText('the page around')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: en['settings.close'] }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(view(false));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(view(true));
    state.failing = false;
    fireEvent.click(await screen.findByRole('button', { name: en['widget.retry'] }));
    expect(await screen.findByText('the screen')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reloads the page from the last boundary of the app, with its own words', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const Broken = () => {
      throw new Error('bad');
    };
    render(
      shell(
        <LoadBoundary language="en" reload>
          <Broken />
        </LoadBoundary>,
      ),
    );
    expect(screen.getByText(en['load.failed'])).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en['load.try-again'] }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
