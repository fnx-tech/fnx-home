import { FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionBridge } from '../../platform/extension/bridge';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { BrowserFacts } from '../welcome/browserFacts';
import { WelcomeGate } from '../welcome/WelcomeGate';
import { WELCOME_DONE_KEY, WELCOME_DONE_VERSION } from '../welcome/welcomeState';
import welcomeAr from '../welcome/words/ar.json';
import welcomeEn from '../welcome/words/en.json';
import { HomeOffer } from './HomeOffer';
import { HOME_ADDRESS } from './homeBrowser';
import { type HomeOfferState, isHomepageVisit, isOfferHidden, OFFER_KEY, OFFER_PAUSE_MS, OFFER_VERSION, pausedState } from './offerState';
import { SetHomeSection } from './SetHomeSection';
import { availableStoreLinks, STORE_LINKS } from './storeLinks';
import ar from './words/ar.json';
import en from './words/en.json';

// the first lazy import in a run is transformed on demand, which can take a few seconds
const SLOW = { timeout: 8000 };
const DAY = 24 * 60 * 60_000;
const NOW = Date.parse('2026-10-22T10:00:00Z');
const CHROME: BrowserFacts = { name: 'Google Chrome', hasExtension: true };
const SAFARI: BrowserFacts = { name: 'Safari', hasExtension: false };

const NO_EXTENSION = { ok: false, reason: 'no-extension' } as const;
const bridgeAnswering = (answer: Awaited<ReturnType<ExtensionBridge['hello']>>): ExtensionBridge => ({
  hello: vi.fn(async () => answer),
  permission: vi.fn(),
  requestPermission: vi.fn(),
  folders: vi.fn(),
  list: vi.fn(),
});
const absent = () => bridgeAnswering(NO_EXTENSION);

function store(seed: { welcomeDone?: boolean; offer?: HomeOfferState } = {}) {
  const made = createDeviceStore(createMemoryBackend(), { now: () => NOW });
  if (seed.welcomeDone) made.write(WELCOME_DONE_KEY, true, WELCOME_DONE_VERSION);
  if (seed.offer) made.write(OFFER_KEY, seed.offer, OFFER_VERSION);
  return made;
}
const offerOf = (made: ReturnType<typeof store>) => made.read<HomeOfferState>(OFFER_KEY, { version: OFFER_VERSION });

function shell(children: React.ReactNode) {
  return (
    <FenixAppProvider brand="fenix" style="soft">
      <TooltipProvider>{children}</TooltipProvider>
    </FenixAppProvider>
  );
}

afterEach(cleanup);

describe('the words', () => {
  it('have the same keys in English and Arabic', () => {
    expect(Object.keys(ar).toSorted()).toEqual(Object.keys(en).toSorted());
  });
});

describe('the marked address', () => {
  it('is the address the pages show and copy', () => {
    expect(HOME_ADDRESS).toBe('https://fnx.tools/?home=1');
  });

  it('is recognised in the query only as home=1', () => {
    expect(isHomepageVisit('?home=1')).toBe(true);
    expect(isHomepageVisit('?a=b&home=1')).toBe(true);
    expect(isHomepageVisit('')).toBe(false);
    expect(isHomepageVisit('?home=0')).toBe(false);
    expect(isHomepageVisit('?homes=1')).toBe(false);
  });
});

describe('the offer', () => {
  it('shows the two ways as links to their pages, with Not now and Done', async () => {
    render(shell(<HomeOffer language="en" store={store({ welcomeDone: true })} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    expect(within(dialog).getByRole('heading', { name: welcomeEn['welcome.finish.title'] })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: welcomeEn['welcome.finish.extension.go'] })).toHaveAttribute('href', '/extension');
    expect(within(dialog).getByRole('link', { name: welcomeEn['welcome.finish.home.go'] })).toHaveAttribute('href', '/make-home');
    expect(within(dialog).getByText(welcomeEn['welcome.finish.lead'])).toBeInTheDocument();
    expect(within(dialog).getAllByText(welcomeEn['welcome.finish.home.title'])).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: en['sethome.later'] })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: en['sethome.done'] })).toBeInTheDocument();
  });

  it('offers only the homepage page where the browser has no extension', async () => {
    render(shell(<HomeOffer language="en" store={store({ welcomeDone: true })} browser={SAFARI} now={NOW} search="" bridge={absent()} />));
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    expect(within(dialog).queryByRole('link', { name: welcomeEn['welcome.finish.extension.go'] })).toBeNull();
    expect(within(dialog).getByRole('link', { name: welcomeEn['welcome.finish.home.go'] })).toHaveAttribute('href', '/make-home');
    expect(within(dialog).getByText(welcomeEn['welcome.finish.lead.one'])).toBeInTheDocument();
  });

  it('puts the focus on a control inside the dialog, never on the dialog box', async () => {
    render(shell(<HomeOffer language="en" store={store({ welcomeDone: true })} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.activeElement).not.toBe(dialog);
  });

  it('is written in Arabic for an Arabic page', async () => {
    render(shell(<HomeOffer language="ar" store={store({ welcomeDone: true })} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    const dialog = await screen.findByRole('dialog', {}, SLOW);
    expect(within(dialog).getByRole('heading', { name: welcomeAr['welcome.finish.title'] })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: ar['sethome.done'] })).toBeInTheDocument();
  });

  it('does not show while the first-visit step has not been done', () => {
    render(shell(<HomeOffer language="en" store={store()} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not open right after the welcome ends, and Not now is kept for 30 days', async () => {
    const made = store();
    render(
      shell(
        <>
          <WelcomeGate language="en" setLanguage={() => undefined} store={made} browser={CHROME} />
          <HomeOffer language="en" store={made} browser={CHROME} search="" bridge={absent()} />
        </>,
      ),
    );
    expect(await screen.findByText('Home for your internet', {}, SLOW)).toBeInTheDocument();
    const before = Date.now();
    fireEvent.click(screen.getByRole('button', { name: "Don't show again" }));
    await waitFor(() => expect(made.read(WELCOME_DONE_KEY, { version: WELCOME_DONE_VERSION })).toBe(true));
    expect(offerOf(made)?.hiddenUntil).toBeGreaterThanOrEqual(before + OFFER_PAUSE_MS);
    expect(screen.queryByText(welcomeEn['welcome.finish.title'])).toBeNull();
  });

  it('is not touched by the welcome\'s "Later"', async () => {
    const made = store();
    render(
      shell(
        <>
          <WelcomeGate language="en" setLanguage={() => undefined} store={made} browser={CHROME} />
          <HomeOffer language="en" store={made} browser={CHROME} search="" bridge={absent()} />
        </>,
      ),
    );
    await screen.findByText('Home for your internet', {}, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(offerOf(made)).toBeUndefined();
    expect(made.read(WELCOME_DONE_KEY, { version: WELCOME_DONE_VERSION })).toBeUndefined();
  });

  it('hides for 30 days after "Not now"', async () => {
    const made = store({ welcomeDone: true });
    render(shell(<HomeOffer language="en" store={made} browser={CHROME} search="" bridge={absent()} />));
    const before = Date.now();
    fireEvent.click(await screen.findByRole('button', { name: en['sethome.later'] }, SLOW));
    expect(offerOf(made)?.hiddenUntil).toBeGreaterThanOrEqual(before + OFFER_PAUSE_MS);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays hidden inside the 30 days and comes back after them', async () => {
    const hiddenUntil = NOW + OFFER_PAUSE_MS;
    expect(OFFER_PAUSE_MS).toBe(30 * DAY);
    expect(isOfferHidden({ hiddenUntil }, NOW + 29 * DAY)).toBe(true);
    expect(isOfferHidden({ hiddenUntil }, hiddenUntil)).toBe(false);
    expect(isOfferHidden({ hiddenUntil }, NOW + 31 * DAY)).toBe(false);
    expect(isOfferHidden(undefined, NOW)).toBe(false);

    const seeded = () => store({ welcomeDone: true, offer: { hiddenUntil } });
    const { unmount } = render(
      shell(<HomeOffer language="en" store={seeded()} browser={CHROME} now={NOW + 29 * DAY} search="" bridge={absent()} />),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    unmount();
    render(shell(<HomeOffer language="en" store={seeded()} browser={CHROME} now={NOW + 31 * DAY} search="" bridge={absent()} />));
    expect(await screen.findByRole('heading', { name: welcomeEn['welcome.finish.title'] }, SLOW)).toBeInTheDocument();
  });

  it('never comes back after "Done"', async () => {
    const made = store({ welcomeDone: true });
    render(shell(<HomeOffer language="en" store={made} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    fireEvent.click(await screen.findByRole('button', { name: en['sethome.done'] }, SLOW));
    expect(offerOf(made)).toEqual({ done: true });
    expect(isOfferHidden({ done: true }, NOW + 400 * DAY)).toBe(true);
  });

  it('is hidden for good when the page was opened with ?home=1, and keeps that fact', async () => {
    const made = store({ welcomeDone: true });
    render(shell(<HomeOffer language="en" store={made} browser={CHROME} now={NOW} search="?home=1" bridge={absent()} />));
    await waitFor(() => expect(offerOf(made)).toEqual({ done: true, homepage: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    render(shell(<HomeOffer language="en" store={made} browser={CHROME} now={NOW + 400 * DAY} search="" bridge={absent()} />));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps "homepage" when "Done" is pressed later', () => {
    expect(pausedState({ done: true, homepage: true }, NOW)).toEqual({ done: true, homepage: true });
    expect(pausedState(undefined, NOW)).toEqual({ hiddenUntil: NOW + OFFER_PAUSE_MS });
  });

  it('is hidden while the extension is installed, and shows once the extension is known to be absent', async () => {
    const present = bridgeAnswering({ ok: true, data: { extensionVersion: '1.0.0', browser: 'chrome' } });
    const { unmount } = render(
      shell(<HomeOffer language="en" store={store({ welcomeDone: true })} browser={CHROME} now={NOW} search="" bridge={present} />),
    );
    await waitFor(() => expect(present.hello).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    unmount();
    render(shell(<HomeOffer language="en" store={store({ welcomeDone: true })} browser={CHROME} now={NOW} search="" bridge={absent()} />));
    expect(await screen.findByRole('dialog', {}, SLOW)).toBeInTheDocument();
  });
});

describe('the settings section', () => {
  it('links to the extension page and the homepage page, and has no store link while the links are unset', () => {
    expect(availableStoreLinks(STORE_LINKS)).toEqual([]);
    render(shell(<SetHomeSection language="en" />));
    expect(screen.getByRole('link', { name: en['sethome.section.extension.page'] })).toHaveAttribute('href', '/extension');
    expect(screen.getByRole('link', { name: en['sethome.section.home.page'] })).toHaveAttribute('href', '/make-home');
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByText(en['sethome.section.extension'])).toBeNull();
  });

  it('shows only the store links that are set', () => {
    render(shell(<SetHomeSection language="en" links={{ chrome: 'https://store.test/chrome', firefox: '' }} />));
    const store = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('https://'));
    expect(store).toHaveLength(1);
    expect(store[0]).toHaveAttribute('href', 'https://store.test/chrome');
    expect(screen.getByText(en['sethome.store.chrome'])).toBeInTheDocument();
    expect(screen.queryByText(en['sethome.store.firefox'])).toBeNull();
  });

  it('is written in Arabic for an Arabic page', () => {
    render(shell(<SetHomeSection language="ar" />));
    expect(screen.getByRole('link', { name: ar['sethome.section.extension.page'] })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: ar['sethome.section.home.page'] })).toBeInTheDocument();
  });
});
