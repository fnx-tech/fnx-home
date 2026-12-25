import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DeviceCapabilitiesProvider, FENIX_UI_VERSION, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { version as homeVersion } from '../../../package.json';
import { publishBackdrop } from '../../platform/cards/useBackdrop';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { AboutPage } from './AboutPage';
import { REPOS, STARTER_GUIDE } from './links';
import ar from './words/ar.json';
import en from './words/en.json';

// The tests' own tools address is empty, which draws the address as plain text; the link is what needs the tap area.
vi.mock('./links', async (importOriginal) => ({ ...(await importOriginal<typeof import('./links')>()), TOOLS: 'https://local.fnx.tools' }));

function about() {
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <AboutPage store={createDeviceStore(createMemoryBackend())} preferred={['en']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
}

afterEach(cleanup);

describe('the About words', () => {
  it('have every key in English and Arabic', () => {
    expect(Object.keys(ar).toSorted()).toEqual(Object.keys(en).toSorted());
    for (const key of Object.keys(en)) expect(ar[key as keyof typeof ar], key).toBeTruthy();
  });
});

describe('the About page', () => {
  it('is titled About fnx.tools and has a way back to the homepage', () => {
    about();
    expect(screen.getByRole('heading', { level: 1, name: 'About fnx.tools' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Close/ })).toHaveAttribute('href', '/');
  });

  it('gives the document its own title', () => {
    about();
    expect(document.title).toBe(en['about.title']);
  });

  it('draws both cards in the same colours when the sky behind is dark on a light page', async () => {
    about();
    act(() => publishBackdrop({ tone: 'dark', pageDark: false }));
    for (const name of ['About fnx.tools', 'Build a widget'])
      expect(screen.getByRole('heading', { name }).closest('[data-backdrop-fit]'), name).toBeNull();
  });

  it('gives the address link a 44px tap area on a touch screen', () => {
    about();
    const external = screen.getAllByRole('link').filter((link) => link.getAttribute('target') === '_blank');
    expect(external.some((link) => link.className.includes('pointer-coarse:after:size-11'))).toBe(true);
  });

  it('links to every public repo with its licence, and to the starter guide, which is published', () => {
    about();
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href')).filter((href) => href?.includes('/learn/'))).toEqual([STARTER_GUIDE]);
    const meta = JSON.parse(readFileSync(join(import.meta.dirname, '../../..', STARTER_GUIDE, 'meta.json'), 'utf8')) as { ready: boolean };
    expect(meta.ready).toBe(true);
    for (const repo of REPOS) {
      const link = links.find((one) => one.getAttribute('href') === `https://github.com/${repo.slug}`);
      expect(link?.textContent).toContain(repo.licence);
    }
  });

  it('lists the five public repos', () => {
    expect(REPOS.map((repo) => repo.slug)).toEqual([
      'fnx-tech/fnx-home',
      'fnx-tech/fnx-tools',
      'fnx-tech/fnx-home-widgets',
      'fnx-tech/fnx-home-widget-examples',
      'fnx-tech/fnx-home-widget-starter',
    ]);
  });

  it('opens the versions dialog from its button with both versions, and gives focus back to the button when it closes', async () => {
    about();
    const button = screen.getByRole('button', { name: /Versions/ });
    button.focus();
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Versions/ }));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Versions' })).toBeTruthy());
    const text = screen.getByRole('dialog').textContent ?? '';
    expect(homeVersion).toBe('1.0.0');
    expect(text).toContain(homeVersion);
    expect(text).toContain(FENIX_UI_VERSION.version);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Versions/ })));
  });
});
