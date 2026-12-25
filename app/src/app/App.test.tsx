import { Button } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OFFER_KEY, OFFER_VERSION } from '../features/set-home/offerState';
import { deviceStore } from '../platform/store/appDeviceStore';
import { App } from './App';

describe('App', () => {
  it('renders the shell, and leaves the one main to each page', () => {
    render(<App>{<span>page</span>}</App>);
    expect(screen.getByText('page')).toBeInTheDocument();
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('shows a short message and a button that reloads when anything below throws, so the page is never blank', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('bad');
    };
    render(
      <App>
        <Broken />
      </App>,
    );
    expect(screen.getByText('This part could not be loaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders a Fenix Button inside the providers', () => {
    render(
      <App>
        <Button>Go</Button>
      </App>,
    );
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });

  it('shows the homepage with the site name for a visitor who set it as the homepage', async () => {
    deviceStore.write(OFFER_KEY, { done: true, homepage: true }, OFFER_VERSION);
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { name: 'fnx.tools' }, { timeout: 8000 })).toBeInTheDocument();
    // The homepage loads its cards lazily; a module still loading when the file ends runs after the test window is gone.
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    unmount();
    deviceStore.remove(OFFER_KEY);
  });

  it.each([
    ['/extension', 'Install the extension'],
    ['/extension/', 'Install the extension'],
    ['/make-home', 'Make fnx.tools your homepage'],
    ['/about', 'About fnx.tools'],
  ])('shows the page for %s instead of the homepage', async (pathname, title) => {
    const { unmount } = render(<App pathname={pathname} />);
    expect(await screen.findByRole('heading', { level: 1, name: title }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'fnx.tools' })).toBeNull();
    unmount();
  });

  it('shows the homepage for / and for any other path to a visitor who set it as the homepage', async () => {
    deviceStore.write(OFFER_KEY, { done: true, homepage: true }, OFFER_VERSION);
    for (const pathname of ['/', '/elsewhere']) {
      const { unmount } = render(<App pathname={pathname} />);
      expect(await screen.findByRole('heading', { name: 'fnx.tools' }, { timeout: 8000 })).toBeInTheDocument();
      await act(async () => {
        await vi.dynamicImportSettled();
      });
      unmount();
    }
    deviceStore.remove(OFFER_KEY);
  });

  it('shows the same start page for an unknown address as for /', async () => {
    const { unmount } = render(<App pathname="/no-such-page" />);
    expect(await screen.findByRole('heading', { name: 'Make this page yours' }, { timeout: 8000 })).toBeInTheDocument();
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    unmount();
  });

  it('shows the visitor page at / when nothing says the visitor has a page of their own', async () => {
    const { unmount } = render(<App pathname="/" />);
    expect(await screen.findByRole('heading', { name: 'Make this page yours' }, { timeout: 8000 })).toBeInTheDocument();
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    unmount();
  });

  it('has exactly one main on every page, with the header and footer outside it: the visitor page, the homepage and the plain pages', async () => {
    cleanup();
    for (const [pathname, homepage] of [
      ['/', false],
      ['/', true],
      ['/about', false],
      ['/extension', false],
      ['/make-home', false],
    ] as const) {
      if (homepage) deviceStore.write(OFFER_KEY, { done: true, homepage: true }, OFFER_VERSION);
      const { unmount } = render(<App pathname={pathname} />);
      await screen.findAllByRole('heading', {}, { timeout: 8000 });
      await act(async () => {
        await vi.dynamicImportSettled();
      });
      const label = `${pathname} ${homepage ? 'home' : ''}`;
      const mains = document.querySelectorAll('main, [role="main"]');
      expect(mains, label).toHaveLength(1);
      for (const outside of document.querySelectorAll('header, footer'))
        expect(mains[0]?.contains(outside), `${label} ${outside.tagName}`).toBe(false);
      unmount();
      deviceStore.remove(OFFER_KEY);
    }
  });
});
