import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import type { AnchorLayout } from '@fenix/ui/anchor-grid';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { DEFAULT_LAYOUT, GRID_VERSION, LAYOUT_KEY } from '../home/defaultLayout';
import { type HomeOfferState, OFFER_KEY, OFFER_VERSION } from '../set-home/offerState';
import { WELCOME_DONE_KEY, WELCOME_DONE_VERSION } from '../welcome/welcomeState';
import { StartPage } from './StartPage';

vi.mock('../home/HomePage', () => ({ HomePage: () => <div>the full home</div> }));
vi.mock('./VisitorPage', () => ({ VisitorPage: () => <div>the visitor page</div> }));

const MOVED: AnchorLayout = {
  ...DEFAULT_LAYOUT,
  base: DEFAULT_LAYOUT.base.map((home) => (home.id === 'clock' && 'dx' in home ? { ...home, dx: 3 } : home)),
};

interface Seed {
  offer?: HomeOfferState;
  welcomeDone?: boolean;
  layout?: AnchorLayout;
}

function store(seed: Seed = {}) {
  const made = createDeviceStore(createMemoryBackend());
  if (seed.offer) made.write(OFFER_KEY, seed.offer, OFFER_VERSION);
  if (seed.welcomeDone) made.write(WELCOME_DONE_KEY, true, WELCOME_DONE_VERSION);
  if (seed.layout) made.write(LAYOUT_KEY, seed.layout, GRID_VERSION);
  return made;
}

function start(seed: Seed, installed: boolean, search = '') {
  document.documentElement.toggleAttribute('data-fnx-extension', installed);
  return render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <StartPage store={store(seed)} search={search} preferred={['en']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
}

const SLOW = { timeout: 8000 };
const visitor = () => screen.findByText('the visitor page', undefined, SLOW);
const home = () => screen.findByText('the full home', undefined, SLOW);

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-fnx-extension');
});

describe('StartPage: which page `/` shows', () => {
  // First in the file: the page's code loads on first use, and later tests find it already loaded.
  it('has exactly one h1 from the first paint, while the page loads and after', async () => {
    start({}, false);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['fnx.tools']);
    await visitor();
    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
  });

  it('shows the visitor page when the extension is not installed, the address is not marked and nothing was arranged', async () => {
    start({}, false);
    expect(await visitor()).toBeInTheDocument();
    expect(screen.queryByText('the full home')).toBeNull();
  });

  it('shows the home when the extension is installed', async () => {
    start({}, true);
    expect(await home()).toBeInTheDocument();
    expect(screen.queryByText('the visitor page')).toBeNull();
  });

  it('shows the home at the marked address', async () => {
    start({}, false, '?home=1');
    expect(await home()).toBeInTheDocument();
    expect(screen.queryByText('the visitor page')).toBeNull();
  });

  it('shows the home when the page was opened at the marked address before', async () => {
    start({ offer: { done: true, homepage: true } }, false);
    expect(await home()).toBeInTheDocument();
  });

  it('shows the home when the saved layout differs from the default one', async () => {
    start({ layout: MOVED }, false);
    expect(await home()).toBeInTheDocument();
  });

  it('still shows the visitor page when the saved layout is the default one', async () => {
    start({ layout: DEFAULT_LAYOUT }, false);
    expect(await visitor()).toBeInTheDocument();
  });

  it('shows the home when the welcome was finished', async () => {
    start({ welcomeDone: true }, false);
    expect(await home()).toBeInTheDocument();
  });

  it('shows the home when the extension is installed and the address is also marked', async () => {
    start({}, true, '?home=1');
    expect(await home()).toBeInTheDocument();
  });

  it('shows the home when a page was arranged and the extension is not installed', async () => {
    start({ layout: MOVED, welcomeDone: true }, false);
    expect(await home()).toBeInTheDocument();
    expect(screen.queryByText('the visitor page')).toBeNull();
  });
});
