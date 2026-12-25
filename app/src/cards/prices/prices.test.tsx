import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardOptionsSheet, type CardOptionsWordKey } from '../../platform/cards/CardOptionsSheet';
import type { CardBox } from '../../platform/cards/types';
import { useCardSettings } from '../../platform/cards/useCardSettings';
import { createServerClient, type ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { pricesDollarOnlyFixture, pricesFixture, pricesGoldK21OnlyFixture, pricesRealFixture } from '../../platform/server/fixtures/prices';
import type { Prices } from '../../platform/server/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { card } from './card';
import { rowsOf } from './chartRows';
import { pricesMenu } from './menu';
import { PricesCard } from './PricesCard';
import { pricesView } from './pricesView';
import { DATA_KEY } from './stored';
import ar from './words/ar.json';
import en from './words/en.json';

// The graph's module is replaced by a counter, so a test can tell whether a size loaded it. The factory runs once, when the module is first imported.
const chart = vi.hoisted(() => ({ loads: 0 }));
vi.mock('./PricesChart', () => {
  chart.loads += 1;
  return { default: () => <div data-testid="chart" /> };
});

const words = { en, ar } as const;
type Lang = keyof typeof words;

function boxOf(size: string, language: Lang = 'en', extra: Partial<CardBox> = {}): CardBox {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const list = words[language] as Record<string, string>;
  return { w, h, size, language, t: (key) => list[key] ?? key, options: {}, id: 'prices', ...extra };
}

/** A store and a client over it. With no `fetcher` the client answers from the contract's fixtures; a fetcher gives it a base address. */
function setup(fetcher?: typeof fetch) {
  const store = createDeviceStore(createMemoryBackend());
  const client = createServerClient({ store, ...(fetcher ? { base: 'https://server.test/api', fetcher } : {}) });
  return { store, client };
}

const down: typeof fetch = async () => {
  throw new TypeError('offline');
};

afterEach(cleanup);

describe('the card definition', () => {
  it('offers 3×2, 4×2, 4×4, 6×4 and 8×6, starts at 3×2 and declares our prices endpoint with its reason and when', () => {
    expect(card.sizes).toEqual([
      { w: 3, h: 2 },
      { w: 4, h: 2 },
      { w: 4, h: 4 },
      { w: 6, h: 4 },
      { w: 8, h: 6 },
    ]);
    expect(card.startSize).toEqual({ w: 3, h: 2 });
    expect(card.outside).toHaveLength(1);
    expect(card.outside[0]).toMatchObject({ address: 'https://fnx.tools/api/prices' });
    expect(card.face).toBe('none');
  });

  it('has a Refresh row in its menu that sends the refresh command', () => {
    const send = vi.fn();
    const [row] = pricesMenu({ t: (key) => key, language: 'en', options: {}, id: 'prices' }, { send } as never);
    expect(row).toMatchObject({ id: 'refresh', label: 'card.prices.menu.refresh' });
    if (row?.type === 'item') row.onSelect();
    expect(send).toHaveBeenCalledWith('refresh');
  });
});

describe('each size shows its own parts', () => {
  it('shows a loading placeholder until the first answer', () => {
    const client = { call: vi.fn(), getCached: vi.fn(() => new Promise(() => {})) } as unknown as ServerClient;
    render(<PricesCard box={boxOf('3x2')} client={client} store={createDeviceStore(createMemoryBackend())} />);
    expect(screen.getByLabelText('Loading the prices')).toHaveAttribute('aria-busy', 'true');
  });

  it('3x2 shows the dollar per 100 USD, its change, when it was updated and its sources; no gold or coins', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('148,500')).toBeInTheDocument();
    expect(screen.getByText('+0.3%')).toBeInTheDocument();
    expect(screen.getByText(/Updated/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Example channel A' })).toHaveAttribute('href', 'https://t.me/example_a');
    expect(screen.queryByText('495,000')).not.toBeInTheDocument();
    expect(screen.queryByText('BTC')).not.toBeInTheDocument();
  });

  it('4x2 adds both gold karats and the three coins, and no graph', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x2')} client={client} store={store} />);
    expect(await screen.findByText('495,000')).toBeInTheDocument();
    expect(screen.getByText('424,000')).toBeInTheDocument();
    expect(screen.getByText('BNB')).toBeInTheDocument();
    for (const symbol of ['BTC', 'ETH']) expect(screen.queryByText(symbol)).not.toBeInTheDocument();
    expect(screen.getByText('98,000')).toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });

  it('loads the graph only at the large size', async () => {
    // This test runs before any other draws the large size: the graph's module must not have been fetched yet.
    for (const size of ['3x2', '4x2']) {
      const { client, store } = setup();
      render(<PricesCard box={boxOf(size)} client={client} store={store} />);
      await screen.findByText(/Updated/);
      cleanup();
    }
    expect(chart.loads).toBe(0);
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x4')} client={client} store={store} />);
    await screen.findByTestId('chart');
    expect(chart.loads).toBe(1);
  });

  it('4x4 adds the graph with a tab for the dollar and one for the coins', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x4')} client={client} store={store} />);
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Dollar' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Coins' })).toBeInTheDocument();
  });

  it('switches the graph between the dollar and the coins', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x4')} client={client} store={store} />);
    await screen.findByTestId('chart');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Coins' }));
    expect(screen.getByRole('tab', { name: 'Coins' })).toHaveAttribute('data-state', 'active');
  });

  it('writes numbers with Western digits in Arabic too, and the words in Arabic', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x2', 'ar')} client={client} store={store} />);
    expect(await screen.findByText('148,500')).toBeInTheDocument();
    expect(screen.getByText(/د\.ع/)).toBeInTheDocument();
    expect(screen.getByText(/آخر تحديث/)).toBeInTheDocument();
  });
});

describe('last data and failure (FT-C6)', () => {
  it('keeps the last answer on the device under card.prices.data', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    await screen.findByText('148,500');
    expect(store.read(DATA_KEY, { version: ENDPOINTS.prices.version })).toEqual(pricesFixture);
  });

  it('shows the kept answer and "Could not update" when the server is down', async () => {
    const { store } = setup();
    store.write(DATA_KEY, pricesFixture, ENDPOINTS.prices.version);
    // an hour later by the client's clock, so the kept answer is old enough to ask again
    const client = createServerClient({ store, base: 'https://server.test/api', fetcher: down, now: () => Date.now() + 3_600_000 });
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Could not update')).toBeInTheDocument();
    expect(screen.getByText('148,500')).toBeInTheDocument();
  });

  it('in a built site with no server address, shows no sample: the not-available words, and no request', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const store = createDeviceStore(createMemoryBackend());
    const client = createServerClient({ store, base: '', fixtures: false, fetcher });
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Prices are not available right now')).toBeInTheDocument();
    expect(screen.queryByText('148,500')).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('says the prices are not available when the server is down and nothing was kept', async () => {
    const { client, store } = setup(down);
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Prices are not available right now')).toBeInTheDocument();
  });
});

describe('the gallery preview', () => {
  it('draws the fixture at once and asks the server for nothing', () => {
    const client: ServerClient = { call: vi.fn(), getCached: vi.fn() };
    render(<PricesCard box={boxOf('4x2', 'en', { preview: true })} client={client} store={createDeviceStore(createMemoryBackend())} />);
    expect(screen.getByText('148,500')).toBeInTheDocument();
    expect(client.getCached).not.toHaveBeenCalled();
    expect(client.call).not.toHaveBeenCalled();
  });
});

describe('prices card: its own design under each surface', () => {
  const draw = async (surface?: CardBox['surface'], surfaceColor?: string) => {
    const { client, store } = setup();
    const { container } = render(<PricesCard box={boxOf('3x2', 'en', { surface, surfaceColor })} client={client} store={store} />);
    await screen.findByText('148,500');
    return container.querySelector('[data-part="frame"]');
  };

  it.each([undefined, 'default'] as const)('Default (%s) is a filled tile with an edge', async (surface) => {
    const frame = await draw(surface);
    expect(frame?.getAttribute('data-surface')).toBe('own');
    expect(frame?.className).toContain('bg-cards-surface');
    expect(frame?.querySelector('[data-part="edge"]')).not.toBeNull();
  });

  it('Transparent keeps only the content, in the same shape', async () => {
    const frame = await draw('transparent');
    expect(frame?.getAttribute('data-surface')).toBe('none');
    expect(frame?.className).not.toContain('bg-cards-surface');
    expect(frame?.querySelector('[data-part="edge"]')).toBeNull();
  });

  it('Colour fills the tile with the picked colour', async () => {
    const frame = await draw('color', 'rgb(1, 2, 3)');
    expect(frame?.getAttribute('data-surface')).toBe('colour');
    expect(frame?.getAttribute('style')).toContain('rgb(1, 2, 3)');
  });

  it('Solid leaves the frame to the platform’s Card', async () => {
    const { client, store } = setup();
    const { container } = render(<PricesCard box={boxOf('3x2', 'en', { surface: 'solid' })} client={client} store={store} />);
    await screen.findByText('148,500');
    expect(container.querySelector('[data-part="frame"]')).toBeNull();
  });
});

describe('the prices card options sheet', () => {
  const sheetWords: Record<CardOptionsWordKey, string> = {
    'card-options.title': 'Card options',
    'card-options.close': 'Close',
    'card-options.surface': 'Surface',
    'card-options.surface.default': 'Default',
    'card-options.surface.solid': 'Solid',
    'card-options.surface.transparent': 'Transparent',
    'card-options.surface.colour': 'Colour',
    'card-options.colour': 'Card colour',
    'card-options.card': 'Card settings',
    'card-options.locked': 'Built in',
    'card-options.duplicate': 'Duplicate',
    'card-options.remove': 'Remove',
    'card-options.saved': 'Saved',
  };
  const folders = [{ folder: 'prices', spec: card, words: { en, ar } }];

  function Sheet({ onClose }: { onClose: () => void }) {
    const settings = useCardSettings(folders, createDeviceStore(createMemoryBackend()));
    return (
      <DeviceCapabilitiesProvider>
        <CardOptionsSheet id="prices" onClose={onClose} settings={settings} language="en" t={(key) => sheetWords[key]} />
      </DeviceCapabilitiesProvider>
    );
  }

  it('opens for a card with no options of its own and every surface choice works', () => {
    render(<Sheet onClose={() => {}} />);
    expect(screen.getByText('Card options')).toBeInTheDocument();
    for (const name of ['Solid', 'Transparent', 'Colour', 'Default']) {
      fireEvent.click(screen.getByRole('radio', { name }));
      expect(screen.getByText('Card options')).toBeInTheDocument();
    }
    expect(screen.queryByText('Card settings')).not.toBeInTheDocument();
  });
});

describe('titles and sources are never cut mid-word', () => {
  const unit = (language: Lang) => words[language]['card.prices.per100'] as string;

  for (const language of ['en', 'ar'] as const) {
    for (const size of ['3x2', '4x2', '4x4', '6x4', '8x6']) {
      it(`${size} in ${language}: no title or source is truncated, and the source names are muted text`, async () => {
        const { client, store } = setup();
        const { container } = render(<PricesCard box={boxOf(size, language)} client={client} store={store} />);
        await screen.findAllByRole('link');
        if (size !== '4x2') expect(screen.getByText(unit(language))).not.toHaveClass('truncate');
        expect(container.querySelector('a .truncate')).not.toBeNull();
        const link = screen.getAllByRole('link')[0] as HTMLElement;
        expect(link.querySelector('.text-text-muted')).not.toBeNull();
        expect(link.className).not.toMatch(/primary/);
      });
    }
  }

  it('keeps the unit on its own muted line under the title, not joined with a dot', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('per 100 USD')).toHaveClass('text-text-muted');
    expect(screen.queryByText(/Dollar · per/)).not.toBeInTheDocument();
  });

  it('shows the first source and puts the others behind a +n button', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    await screen.findByText('148,500');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    const more = screen.getByRole('button', { name: '2 more sources' });
    expect(more).toHaveTextContent('+2');
    fireEvent.click(more);
    expect(await screen.findByRole('link', { name: 'Example channel B' })).toHaveAttribute('href', 'https://t.me/example_b');
    expect(screen.getByRole('link', { name: 'CoinGecko' })).toBeInTheDocument();
  });

  it('writes the +n button label in Arabic', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2', 'ar')} client={client} store={store} />);
    await screen.findByText('148,500');
    expect(screen.getByRole('button', { name: 'مصادر أخرى: 2' })).toBeInTheDocument();
  });
});

describe('an answer with parts missing', () => {
  const answering =
    (answer: Prices): typeof fetch =>
    async () =>
      new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const sizes = ['3x2', '4x2', '4x4', '6x4', '8x6'];
  const drawn = async (answer: Prices, size: string, language: Lang = 'en') => {
    const { client, store } = setup(answering(answer));
    const view = render(<PricesCard box={boxOf(size, language)} client={client} store={store} />);
    await screen.findByText(/Updated|آخر تحديث/);
    return view;
  };
  const { dollar: _d, ...withoutDollar } = pricesFixture;
  const { gold: _g, ...withoutGold } = pricesFixture;
  const { k18: _k, ...k21Only } = pricesFixture.gold ?? { sources: [] };

  afterEach(() => vi.useRealTimers());

  it.each(sizes)('draws the dollar-only, gold-21-only and real answers at %s without error', async (size) => {
    for (const answer of [pricesDollarOnlyFixture, pricesGoldK21OnlyFixture, pricesRealFixture]) {
      await drawn(answer, size);
      cleanup();
    }
  });

  it('shows no 18 karat row when it is absent, and no gold block when gold is absent', async () => {
    await drawn({ ...pricesFixture, gold: k21Only }, '4x2');
    expect(screen.getByText('495,000')).toBeInTheDocument();
    expect(screen.queryByText('18 karat')).not.toBeInTheDocument();
    expect(screen.queryByText('424,000')).not.toBeInTheDocument();
    cleanup();
    await drawn(withoutGold as Prices, '4x2');
    expect(screen.getByText('148,500')).toBeInTheDocument();
    expect(screen.queryByText(/Gold/)).not.toBeInTheDocument();
  });

  it('shows no dollar and no dollar chart when the dollar is absent', async () => {
    await drawn(withoutDollar as Prices, '4x4');
    expect(screen.queryByText('148,500')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Dollar' })).not.toBeInTheDocument();
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
  });

  it('4x4 shows no dollar tab and one chart when only the coins have history', async () => {
    await drawn({ ...pricesFixture, history: { dollar: [], coins: pricesFixture.history.coins } } as Prices, '4x4');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(await screen.findAllByTestId('chart')).toHaveLength(1);
  });

  it('4x4 draws no chart when nothing has history', async () => {
    await drawn({ ...pricesFixture, history: { dollar: [], coins: {} } } as Prices, '4x4');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });

  it('shows only the coins when nothing else is there, and only the dollar chart when there are no coins', async () => {
    await drawn({ ...pricesFixture, dollar: undefined, gold: undefined } as Prices, '3x2');
    expect(screen.getByText('Bitcoin (BTC)')).toBeInTheDocument();
    cleanup();
    await drawn(pricesDollarOnlyFixture, '4x4');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
  });

  it('uses the failed state for an answer with nothing to draw', async () => {
    const { client, store } = setup(down);
    store.write(DATA_KEY, { ...pricesFixture, dollar: undefined, gold: undefined, coins: [] }, ENDPOINTS.prices.version);
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Prices are not available right now')).toBeInTheDocument();
  });

  describe('the posting date', () => {
    const NOW = '2026-12-21T09:00:00Z';
    const at = () => vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(NOW) });

    it('shows the day of a price posted over 24 hours ago, in English and in Arabic, at 4x2 and 4x4', async () => {
      for (const size of ['4x2', '4x4', '6x4', '8x6']) {
        at();
        await drawn(pricesRealFixture, size);
        expect(screen.getByText('Dec 17')).toBeInTheDocument();
        expect(screen.queryByText('Dec 20')).not.toBeInTheDocument();
        cleanup();
        await drawn(pricesRealFixture, size, 'ar');
        expect(screen.getByText('17 ديسمبر')).toBeInTheDocument();
        cleanup();
      }
    });

    it('shows nothing for a fresh price, and no date at the small size', async () => {
      at();
      await drawn({ ...pricesRealFixture, gold: { ...pricesRealFixture.gold, sources: [], postedAt: '2026-12-21T08:00:00Z' } }, '4x2');
      expect(screen.queryByText(/Dec/)).not.toBeInTheDocument();
      cleanup();
      await drawn(pricesRealFixture, '3x2');
      expect(screen.queryByText(/Dec/)).not.toBeInTheDocument();
    });
  });
});

describe('the icons and their tooltips', () => {
  const triggers = (container: HTMLElement) => container.querySelectorAll('span[data-state="closed"]');
  const goldCoin = (container: HTMLElement) => container.querySelector('svg.text-status-warning');
  const goldTrigger = (container: HTMLElement) => {
    const trigger = goldCoin(container)?.closest('span');
    if (!trigger) throw new Error('no gold coin drawn');
    return trigger;
  };
  const named = (name: string) => screen.getByText(name).parentElement as HTMLElement;
  // Timers are faked only after the card has drawn: the tooltip opens a second after the pointer arrives.
  const hover = async (trigger: HTMLElement) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fireEvent.pointerMove(trigger);
      await act(async () => vi.advanceTimersByTimeAsync(1000));
    } finally {
      vi.useRealTimers();
    }
  };
  const answering =
    (answer: Prices): typeof fetch =>
    async () =>
      new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const shown = async (size: string, language: Lang = 'en', answer?: Prices) => {
    const { client, store } = setup(answer ? answering(answer) : undefined);
    const view = render(<PricesCard box={boxOf(size, language)} client={client} store={store} />);
    await screen.findByText(/Updated|آخر تحديث/);
    return view.container;
  };

  it('3x2 shows the dollar icon before the word Dollar, and no other icon', async () => {
    const container = await shown('3x2');
    expect(triggers(container)).toHaveLength(1);
    expect(screen.getByText('Dollar')).toBeInTheDocument();
    expect(goldCoin(container)).toBeNull();
    expect(screen.queryByText(/Bitcoin|Ethereum/)).not.toBeInTheDocument();
  });

  it.each(['4x2', '4x4', '6x4'])('%s shows the dollar, gold coin, Bitcoin, Ethereum and generic coin icons', async (size) => {
    const container = await shown(size);
    expect(triggers(container)).toHaveLength(5);
    expect(goldCoin(container)).not.toBeNull();
    expect(screen.getByText('Bitcoin (BTC)')).toBeInTheDocument();
    expect(screen.getByText('Ethereum (ETH)')).toBeInTheDocument();
    expect(screen.getAllByText(/Dollar/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Gold/).length).toBeGreaterThan(0);
  });

  it('4x2 names the dollar icon for screen readers, because its word drops in a narrow box', async () => {
    await shown('4x2');
    expect(screen.getByText('Dollar · per 100 USD')).toHaveClass('sr-only');
  });

  it.each(['4x2', '4x4', '6x4'])('%s shows Bitcoin and Ethereum without symbols and keeps a third coin’s', async (size) => {
    await shown(size);
    expect(screen.queryByText('BTC')).not.toBeInTheDocument();
    expect(screen.queryByText('ETH')).not.toBeInTheDocument();
    expect(screen.getByText('98,000')).toBeInTheDocument();
    expect(screen.getByText('3,900')).toBeInTheDocument();
    expect(screen.getByText('BNB')).toBeInTheDocument();
    expect(screen.queryByText(/\(BNB\)/)).not.toBeInTheDocument();
  });

  it("opens a coin icon's tooltip on hover with its name and symbol", async () => {
    await shown('4x2');
    await hover(named('Ethereum (ETH)'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Ethereum (ETH)');
  });

  it("opens the dollar icon's tooltip with the name and unit, in English and in Arabic", async () => {
    await shown('4x2');
    await hover(named('Dollar · per 100 USD'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Dollar · per 100 USD');
    cleanup();
    await shown('4x2', 'ar');
    await hover(named('الدولار · لكل 100 دولار'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('الدولار · لكل 100 دولار');
  });

  it("opens the gold coin's tooltip with the name and unit, in English and in Arabic", async () => {
    const container = await shown('4x2');
    await hover(goldTrigger(container));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Gold · per mithqal');
    cleanup();
    const arabic = await shown('4x2', 'ar');
    await hover(goldTrigger(arabic));
    expect(screen.getByRole('tooltip')).toHaveTextContent('الذهب · للمثقال');
  });

  it('draws only the dollar icon for a dollar-only answer', async () => {
    for (const size of ['3x2', '4x2', '4x4', '6x4', '8x6']) {
      const container = await shown(size, 'en', pricesDollarOnlyFixture);
      expect(triggers(container)).toHaveLength(1);
      expect(goldCoin(container)).toBeNull();
      expect(screen.queryByText(/BTC|ETH/)).not.toBeInTheDocument();
      cleanup();
    }
  });

  it('draws only the gold coin for a gold-only answer', async () => {
    for (const size of ['3x2', '4x2', '4x4', '6x4', '8x6']) {
      const container = await shown(size, 'en', pricesGoldK21OnlyFixture);
      expect(triggers(container)).toHaveLength(1);
      expect(goldCoin(container)).not.toBeNull();
      expect(screen.queryByText(/Bitcoin|Ethereum|Dollar/)).not.toBeInTheDocument();
      cleanup();
    }
  });
});

describe('fitting its box', () => {
  it('keeps the plus before the number in Arabic by reading the count left to right', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('3x2', 'ar')} client={client} store={store} />);
    await screen.findByText('148,500');
    const count = screen.getByText('+2');
    expect(count).toHaveAttribute('dir', 'ltr');
  });

  it('lists a gold source only when a gold karat is shown', async () => {
    const hidden = { name: 'Hidden gold', url: 'https://t.me/hidden_gold' };
    const view = (gold: Prices['gold']) =>
      pricesView({
        prices: { ...pricesFixture, gold },
        savedAt: Date.now(),
        now: Date.now(),
        hasFailed: false,
        language: 'en',
        t: (key) => key,
      });
    expect(view({ change24h: 0.2, sources: [hidden] }).sources.map((source) => source.name)).not.toContain('Hidden gold');
    expect(view({ k21: 495000, sources: [hidden] }).sources.map((source) => source.name)).toContain('Hidden gold');
  });

  it('4x2 lets the two karats wrap to a second line instead of cutting the gold label', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x2')} client={client} store={store} />);
    const label = await screen.findByText('Gold 21 karat');
    expect(label.closest('.flex-wrap')).not.toBeNull();
  });

  it('never truncates a gold label, and lets the posted date wrap under it', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x4')} client={client} store={store} />);
    const label = await screen.findByText('21 karat');
    expect(label).not.toHaveClass('truncate');
    expect(label.parentElement).toHaveClass('flex-wrap');
  });

  it.each(['en', 'ar'] as const)('reads a source name left to right in %s, at every size', async (language) => {
    for (const size of ['3x2', '4x2', '4x4', '6x4', '8x6']) {
      const { client, store } = setup();
      const { container } = render(<PricesCard box={boxOf(size, language)} client={client} store={store} />);
      await screen.findAllByRole('link');
      const isolated = container.querySelectorAll('a bdi[dir="ltr"]');
      expect(isolated.length).toBe(screen.getAllByRole('link').length);
      cleanup();
    }
  });

  it.each(['3x2', '4x2', '4x4', '6x4', '8x6'])('%s measures its own box and drops its lower parts by the box height', async (size) => {
    const { client, store } = setup();
    const { container } = render(<PricesCard box={boxOf(size)} client={client} store={store} />);
    await screen.findByText(/Updated/);
    expect(container.querySelector('[class*="container-type:size"]')).not.toBeNull();
    expect(container.querySelector('[class*="@container(max-height"]')).not.toBeNull();
  });
});

describe('the price in a narrow box', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('3x2 steps the price down a size when it would be wider than the box', async () => {
    const { client, store } = setup();
    const { unmount } = render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    const roomy = (await screen.findByText('148,500')).className;
    unmount();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 96, height: 60 } as DOMRect);
    render(<PricesCard box={boxOf('3x2')} client={client} store={store} />);
    expect((await screen.findByText('148,500')).className).not.toBe(roomy);
  });
});

describe('a coin and its price are one unit', () => {
  it('puts the coin icon in the same unit as its own price, not beside another coin’s', async () => {
    const { client, store } = setup();
    render(<PricesCard box={boxOf('4x2')} client={client} store={store} />);
    await screen.findByText('98,000');
    const bitcoin = screen.getByText('98,000').parentElement as HTMLElement;
    const ethereum = screen.getByText('3,900').parentElement as HTMLElement;
    expect(bitcoin).toContainElement(screen.getByText('Bitcoin (BTC)'));
    expect(bitcoin).not.toContainElement(screen.getByText('Ethereum (ETH)'));
    expect(ethereum).toContainElement(screen.getByText('Ethereum (ETH)'));
    expect(screen.getByText('BNB').parentElement).toContainElement(screen.getByText('640'));
  });
});

describe('the two larger sizes', () => {
  const answering =
    (answer: Prices): typeof fetch =>
    async () =>
      new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const drawn = async (size: string, language: Lang = 'en', answer?: Prices) => {
    const { client, store } = setup(answer ? answering(answer) : undefined);
    render(<PricesCard box={boxOf(size, language)} client={client} store={store} />);
    await screen.findByText(/Updated|آخر تحديث/);
  };

  it('6x4 shows the dollar, the gold karats, the three coins with their changes, and the graph under tabs', async () => {
    await drawn('6x4');
    for (const text of ['148,500', '+0.3%', '495,000', '424,000', '-0.4%', '98,000', '+1.2%', '3,900', '-0.8%', 'BNB', '640', '+0.1%']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText('per 100 USD')).toBeInTheDocument();
    expect(screen.getByText('per mithqal')).toBeInTheDocument();
    expect(await screen.findByTestId('chart')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Dollar' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Coins' })).toBeInTheDocument();
  });

  it('6x4 shows the first source and puts the others behind a +n button', async () => {
    await drawn('6x4');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '2 more sources' })).toBeInTheDocument();
  });

  it('8x6 lists the coins by name with their symbols, and the dollar and gold numbers', async () => {
    await drawn('8x6');
    expect(screen.getByText('Bitcoin')).toBeInTheDocument();
    expect(screen.getByText('Ethereum')).toBeInTheDocument();
    expect(screen.getByText('BTC')).toBeInTheDocument();
    expect(screen.getByText('ETH')).toBeInTheDocument();
    for (const text of ['148,500', '495,000', '424,000', '98,000', '+1.2%']) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('8x6 draws both graphs at once under their titles, with no tabs', async () => {
    await drawn('8x6');
    expect(await screen.findAllByTestId('chart')).toHaveLength(2);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getAllByText('Dollar')).toHaveLength(2);
    expect(screen.getByText('Coins')).toBeInTheDocument();
  });

  it('8x6 lists every source by name as a link, with no +n button', async () => {
    await drawn('8x6');
    for (const [name, href] of [
      ['Example channel A', 'https://t.me/example_a'],
      ['Example channel B', 'https://t.me/example_b'],
      ['CoinGecko', 'https://www.coingecko.com'],
    ] as const) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(screen.queryByRole('button', { name: /more sources/ })).not.toBeInTheDocument();
  });

  it.each(['6x4', '8x6'])('%s with the dollar alone shows its price and one graph, no gold and no coins', async (size) => {
    await drawn(size, 'en', pricesDollarOnlyFixture);
    expect(screen.getByText('148,500')).toBeInTheDocument();
    expect(await screen.findAllByTestId('chart')).toHaveLength(1);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByText(/Gold|Coins/)).not.toBeInTheDocument();
  });

  it.each(['6x4', '8x6'])('%s with gold 21 karat alone shows it, no dollar, no 18 karat and no graph', async (size) => {
    await drawn(size, 'en', pricesGoldK21OnlyFixture);
    expect(screen.getByText('885,000')).toBeInTheDocument();
    expect(screen.getByText('21 karat')).toBeInTheDocument();
    expect(screen.queryByText('18 karat')).not.toBeInTheDocument();
    expect(screen.queryByText('Dollar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });

  it('8x6 draws no dollar graph when the dollar has no history', async () => {
    await drawn('8x6', 'en', { ...pricesFixture, history: { dollar: [], coins: pricesFixture.history.coins } });
    expect(await screen.findAllByTestId('chart')).toHaveLength(1);
    expect(screen.getAllByText('Dollar')).toHaveLength(1);
  });

  it('8x6 in Arabic writes the words in Arabic and the numbers in Western digits', async () => {
    await drawn('8x6', 'ar');
    expect(screen.getAllByText('الدولار')).toHaveLength(2);
    expect(screen.getByText('العملات الرقمية')).toBeInTheDocument();
    expect(screen.getByText('148,500')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CoinGecko' })).toBeInTheDocument();
  });

  it.each(['6x4', '8x6'])('%s says "Could not update" over the kept answer when the server is down', async (size) => {
    const { store } = setup();
    store.write(DATA_KEY, pricesFixture, ENDPOINTS.prices.version);
    const client = createServerClient({ store, base: 'https://server.test/api', fetcher: down, now: () => Date.now() + 3_600_000 });
    render(<PricesCard box={boxOf(size)} client={client} store={store} />);
    expect(await screen.findByText('Could not update')).toBeInTheDocument();
    expect(screen.getByText('148,500')).toBeInTheDocument();
  });

  it.each(['6x4', '8x6'])('%s says the prices are not available when the server is down and nothing was kept', async (size) => {
    const { client, store } = setup(down);
    render(<PricesCard box={boxOf(size)} client={client} store={store} />);
    expect(await screen.findByText('Prices are not available right now')).toBeInTheDocument();
  });

  it.each(['6x4', '8x6'])('%s draws the fixture in a preview without asking the server', (size) => {
    const client: ServerClient = { call: vi.fn(), getCached: vi.fn() };
    render(<PricesCard box={boxOf(size, 'en', { preview: true })} client={client} store={createDeviceStore(createMemoryBackend())} />);
    expect(screen.getByText('148,500')).toBeInTheDocument();
    expect(client.getCached).not.toHaveBeenCalled();
  });
});

describe('the rows of the coins graph', () => {
  const hour = 3_600_000;
  it('puts each coin on its own day, also when one has fewer points or is seconds off', () => {
    const day = Date.UTC(2026, 11, 1);
    const history = {
      dollar: [],
      coins: {
        a: [0, 24, 48].map((h, i) => ({ t: day + h * hour, v: 100 + i * 10 })),
        b: [{ t: day + 48 * hour + 7_000, v: 5 }],
      },
    };
    const coins = [
      { id: 'a', symbol: 'A' },
      { id: 'b', symbol: 'B' },
    ];
    expect(rowsOf('coins', history, coins)).toEqual([
      { t: day, a: 0 },
      { t: day + 24 * hour, a: 10 },
      { t: day + 48 * hour, a: 20, b: 0 },
    ]);
  });
});
