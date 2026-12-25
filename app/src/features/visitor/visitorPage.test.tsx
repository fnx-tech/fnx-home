import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { languageCatalog } from '../../platform/language/words';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { listTools } from '../../platform/tools/tools';
import { CHOICE_KEY, USAGE_VERSION, VISITOR_KEY } from '../../platform/usage/usage';
import { type HomeOfferState, OFFER_PAUSE_MS } from '../set-home/offerState';
import { INVITE_KEY, INVITE_VERSION } from './inviteState';
import { VisitorPage } from './VisitorPage';
import ar from './words/ar.json';
import en from './words/en.json';

const counted = vi.hoisted(() => ({ toolOpened: vi.fn(), homeOpened: vi.fn() }));
vi.mock('../../platform/usage/usage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../platform/usage/usage')>()),
  usage: counted,
}));
vi.mock('./Widget', () => ({ Widget: ({ entry }: { entry: { id: string } }) => <div data-testid={`widget-${entry.id}`} /> }));

const NOW = Date.parse('2026-12-23T10:00:00Z');
const DAY = 24 * 60 * 60_000;

function page(seed?: HomeOfferState, now = NOW) {
  const made = createDeviceStore(createMemoryBackend(), { now: () => NOW });
  if (seed) made.write(INVITE_KEY, seed, INVITE_VERSION);
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <VisitorPage store={made} preferred={['en']} now={now} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
  return made;
}

const invitation = () => screen.queryByRole('heading', { name: en['invite.title'] });

beforeEach(() => {
  counted.toolOpened.mockClear();
  counted.homeOpened.mockClear();
});
afterEach(cleanup);

describe('the visitor page words', () => {
  it('have every key in English and Arabic', () => {
    expect(Object.keys(ar).toSorted()).toEqual(Object.keys(en).toSorted());
    for (const key of Object.keys(en)) expect(ar[key as keyof typeof ar], key).toBeTruthy();
  });
});

describe('the visitor page', () => {
  it('shows the clock, the weather, the search, the invitation and the tools, and no welcome or home offer', () => {
    page();
    for (const id of ['clock', 'weather', 'search']) expect(screen.getByTestId(`widget-${id}`)).toBeInTheDocument();
    expect(invitation()).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Tools' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('counts one visitor-page open', () => {
    page();
    expect(counted.homeOpened).toHaveBeenCalledTimes(1);
    expect(counted.homeOpened).toHaveBeenCalledWith('visitor');
  });

  it('leads the invitation to the extension page and the homepage page', () => {
    page();
    const section = within(screen.getByRole('region', { name: en['invite.title'] }));
    expect(section.getByRole('link', { name: /extension/i })).toHaveAttribute('href', '/extension');
    expect(section.getByRole('link', { name: /homepage/i })).toHaveAttribute('href', '/make-home');
  });

  it('puts the tool count in the search field and counts a tool opened from the visitor page', () => {
    page();
    const tools = listTools();
    expect(screen.getByPlaceholderText(`Search ${tools.length} tools`)).toBeInTheDocument();
    const first = tools[0];
    if (!first) throw new Error('the app lists no tools');
    const link = screen.getAllByRole('link').find((one) => one.getAttribute('href') === first.path);
    if (!link) throw new Error('the tool has no link');
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(counted.toolOpened).toHaveBeenCalledWith(first.id, 'visitor-page');
  });

  it('explains where editing comes from when edit is pressed', () => {
    page();
    fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
    expect(screen.getByText(en['edit.title'])).toBeInTheDocument();
  });
});

describe('the invitation card', () => {
  it('closes, keeps closed for 30 days in the store like the home offer, and is gone', () => {
    const made = page();
    fireEvent.click(screen.getByRole('button', { name: en['invite.close'] }));
    expect(invitation()).toBeNull();
    const saved = made.read<HomeOfferState>(INVITE_KEY, { version: INVITE_VERSION });
    expect(saved?.hiddenUntil).toBeGreaterThan(Date.now() + OFFER_PAUSE_MS - DAY);
  });

  it('draws the close button filled and off the backdrop, so it reads on any sky', () => {
    page();
    const close = screen.getByRole('button', { name: en['invite.close'] });
    expect(close.closest('[data-backdrop-fit]')).toBeNull();
    expect(close.closest('[data-backdrop-plate]')).toBeNull();
  });

  it('has exactly one h1', () => {
    page();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('stays away inside the 30 days', () => {
    page({ hiddenUntil: NOW + OFFER_PAUSE_MS }, NOW + 29 * DAY);
    expect(invitation()).toBeNull();
  });

  it('returns after the 30 days', () => {
    page({ hiddenUntil: NOW + OFFER_PAUSE_MS }, NOW + 31 * DAY);
    expect(invitation()).toBeInTheDocument();
  });
});

describe('the visitor page settings', () => {
  const SLOW = { timeout: 8000 };
  const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    return screen.findByRole('dialog', { name: 'Settings' }, SLOW);
  };

  it('opens the settings sheet with only language, dark and light, usage counting and About', async () => {
    page();
    const sheet = await open();
    const headings = within(sheet)
      .getAllByRole('heading')
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Settings', 'Language', 'Dark and light', 'Usage counting', 'About']);
    expect(within(sheet).getByRole('link', { name: 'About fnx.tools' })).toHaveAttribute('href', '/about');
  });

  it('follows a changed language with the page and its direction', async () => {
    const made = page();
    await open();
    await act(async () => {
      await languageCatalog.load('ar');
      made.write('language', 'ar', 1);
    });
    await waitFor(() => expect(screen.queryByRole('heading', { name: en['invite.title'], hidden: true })).toBeNull(), SLOW);
    expect(screen.getByRole('heading', { name: ar['invite.title'], hidden: true })).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    document.documentElement.removeAttribute('dir');
    document.documentElement.removeAttribute('lang');
  });

  it('draws exactly one main, around its middle part, with the header and footer outside it', () => {
    page();
    const mains = document.querySelectorAll('main');
    expect(mains).toHaveLength(1);
    for (const outside of document.querySelectorAll('header, footer')) expect(mains[0]?.contains(outside)).toBe(false);
  });

  it('deletes the visitor number when counting is switched off there', async () => {
    const made = page();
    made.write(VISITOR_KEY, '0123456789abcdef', USAGE_VERSION);
    const sheet = await open();
    fireEvent.click(within(sheet).getByRole('switch'));
    expect(made.read(CHOICE_KEY, { version: USAGE_VERSION })).toBe('no');
    expect(made.read(VISITOR_KEY, { version: USAGE_VERSION })).toBeUndefined();
  });
});
