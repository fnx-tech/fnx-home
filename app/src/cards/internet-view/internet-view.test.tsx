import { DeviceCapabilitiesProvider } from '@fenix/ui';
import { cleanup, render as renderPlain, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { createServerClient, type ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { visitorFixture, visitorFixtureV6 } from '../../platform/server/fixtures/visitor';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { BrowserFacts } from '../../platform/visitor/browserFacts';
import { card } from './card';
import { InternetCard } from './InternetCard';
import { internetMenu } from './menu';
import { DATA_KEY } from './stored';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
type Lang = keyof typeof words;

const FACTS: BrowserFacts = {
  browser: 'Chrome 131',
  system: 'Windows',
  screen: '1920 × 1080',
  language: 'en-GB',
  timeZone: 'Asia/Baghdad',
};

function boxOf(size: string, language: Lang = 'en', extra: Partial<CardBox> = {}): CardBox {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const list = words[language] as Record<string, string>;
  return { w, h, size, language, t: (key) => list[key] ?? key, options: {}, id: 'internet-view', ...extra };
}

/** A store and a client over it. With no `fetcher` the client answers from the contract's fixtures. */
function setup(fetcher?: typeof fetch) {
  const store = createDeviceStore(createMemoryBackend());
  const client = createServerClient({ store, ...(fetcher ? { base: 'https://server.test/api', fetcher } : {}) });
  return { store, client };
}

const down: typeof fetch = async () => {
  throw new TypeError('offline');
};

const answering =
  (body: unknown): typeof fetch =>
  async () =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** The card reads the device size from the library, so it is drawn inside the provider. */
const render = (ui: ReactElement) => renderPlain(ui, { wrapper: DeviceCapabilitiesProvider });

afterEach(cleanup);

describe('the card definition', () => {
  it('offers 3×2, 4×2 and 4×6, starts at 3×2 and declares our visitor endpoint with its reason and when', () => {
    expect(card.sizes).toEqual([
      { w: 3, h: 2 },
      { w: 4, h: 2 },
      { w: 4, h: 6 },
    ]);
    expect(card.startSize).toEqual({ w: 3, h: 2 });
    expect(card.outside).toHaveLength(1);
    expect(card.outside[0]).toMatchObject({ address: 'https://fnx.tools/api/visitor' });
    expect(card.face).toBe('none');
  });

  it('has a Refresh row in its menu', () => {
    const send = vi.fn();
    const [row] = internetMenu({ t: (key) => key, language: 'en', options: {}, id: 'internet-view' }, { send } as never);
    if (row?.type === 'item') row.onSelect();
    expect(send).toHaveBeenCalledWith('refresh');
  });
});

describe('each size shows its own parts', () => {
  it('3x2 shows the address and the country; no city, provider or browser', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.getByText('Iraq')).toBeInTheDocument();
    expect(screen.queryByText('Baghdad')).not.toBeInTheDocument();
    expect(screen.queryByText('Chrome 131')).not.toBeInTheDocument();
  });

  it('4x2 adds the city, the provider and the browser', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.getByText('Iraq · Baghdad')).toBeInTheDocument();
    expect(screen.getByText('Example Telecom')).toBeInTheDocument();
    expect(screen.getByText('Chrome 131')).toBeInTheDocument();
    expect(screen.queryByText('1920 × 1080')).not.toBeInTheDocument();
  });

  it('4x6 adds the screen, language, time zone, the note, the headers and the data credit', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
    expect(screen.getByText('British English')).toBeInTheDocument();
    expect(screen.getByText('Asia/Baghdad')).toBeInTheDocument();
    expect(screen.getByText('Shown back to you only. Our server does not store your address.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Sent with every request' })).getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Accept-Language')).toBeInTheDocument();
    expect(screen.getByText('IP geolocation by DB-IP')).toBeInTheDocument();
  });

  it('shows an IPv6 address whole', async () => {
    const { client, store } = setup(answering(visitorFixtureV6));
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('2001:db8::7')).toBeInTheDocument();
  });

  it('writes the place in Arabic and the numbers in Western digits', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x6', 'ar')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.getByText(/العراق/)).toBeInTheDocument();
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
  });

  it('leaves out what the server did not know', async () => {
    const { client, store } = setup(answering({ ...visitorFixture, country: undefined, city: undefined, provider: undefined }));
    render(<InternetCard box={boxOf('4x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.queryByText('Provider')).not.toBeInTheDocument();
    expect(screen.queryByText('Place')).not.toBeInTheDocument();
  });

  it('shows the data credit only when the answer holds a country, city or provider, and never a Provider label with no value', async () => {
    const empty = { ...visitorFixture, country: undefined, city: undefined, provider: '  ' };
    const { client, store } = setup(answering(empty));
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.queryByText('IP geolocation by DB-IP')).not.toBeInTheDocument();
    expect(screen.queryByText('Provider')).not.toBeInTheDocument();
  });

  it('reads the data credit left to right in Arabic', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x6', 'ar')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('IP geolocation by DB-IP')).toHaveAttribute('dir', 'ltr');
  });
});

describe('with the server down', () => {
  it('still shows the browser facts, and says the address is not available when none was kept', async () => {
    const { client, store } = setup(down);
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('Not available right now')).toBeInTheDocument();
    expect(screen.getByText('Chrome 131')).toBeInTheDocument();
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
    expect(screen.getByText('Could not update')).toBeInTheDocument();
  });

  it('in a built site with no server address, shows no sample address and no request is made', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const store = createDeviceStore(createMemoryBackend());
    const client = createServerClient({ store, base: '', fixtures: false, fetcher });
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('Not available right now')).toBeInTheDocument();
    expect(screen.queryByText('203.0.113.7')).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('shows the address it kept last', async () => {
    const { store } = setup();
    store.write(DATA_KEY, visitorFixture, ENDPOINTS.visitor.version);
    const client = createServerClient({ store, base: 'https://server.test/api', fetcher: down });
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('Could not update')).toBeInTheDocument();
    expect(screen.getByText('203.0.113.7')).toBeInTheDocument();
  });
});

describe('what is kept', () => {
  it('writes nothing but card.internet-view.data', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    await screen.findByText('203.0.113.7');
    expect(store.keys()).toEqual([DATA_KEY]);
  });
});

describe('the gallery preview', () => {
  it('draws the fixture at once and asks the server for nothing', () => {
    const client: ServerClient = { call: vi.fn(), getCached: vi.fn() };
    render(
      <InternetCard
        box={boxOf('4x2', 'en', { preview: true })}
        client={client}
        store={createDeviceStore(createMemoryBackend())}
        facts={FACTS}
      />,
    );
    expect(screen.getByText('203.0.113.7')).toBeInTheDocument();
    expect(client.getCached).not.toHaveBeenCalled();
    expect(client.call).not.toHaveBeenCalled();
  });
});

describe('internet card: its own design under each surface', () => {
  const draw = async (surface?: CardBox['surface'], surfaceColor?: string) => {
    const { client, store } = setup();
    const { container } = render(
      <InternetCard box={boxOf('3x2', 'en', { surface, surfaceColor })} client={client} store={store} facts={FACTS} />,
    );
    await screen.findByText('203.0.113.7');
    return container.querySelector('[data-part="frame"]');
  };

  it('Default is a filled tile with an edge', async () => {
    const frame = await draw();
    expect(frame?.getAttribute('data-surface')).toBe('own');
    expect(frame?.querySelector('[data-part="edge"]')).not.toBeNull();
  });

  it('Transparent keeps only the content', async () => {
    const frame = await draw('transparent');
    expect(frame?.getAttribute('data-surface')).toBe('none');
    expect(frame?.querySelector('[data-part="edge"]')).toBeNull();
  });

  it('Colour fills the tile with the picked colour', async () => {
    const frame = await draw('color', 'rgb(1, 2, 3)');
    expect(frame?.getAttribute('data-surface')).toBe('colour');
    expect(frame?.getAttribute('style')).toContain('rgb(1, 2, 3)');
  });

  it('Solid leaves the frame to the platform’s Card', async () => {
    const { client, store } = setup();
    const { container } = render(
      <InternetCard box={boxOf('3x2', 'en', { surface: 'solid' })} client={client} store={store} facts={FACTS} />,
    );
    await screen.findByText('203.0.113.7');
    expect(container.querySelector('[data-part="frame"]')).toBeNull();
  });
});

describe('fitting its box', () => {
  it.each(['3x2', '4x6'])('%s measures its own box so a small one drops parts by height', async (size) => {
    const { client, store } = setup();
    const { container } = render(<InternetCard box={boxOf(size)} client={client} store={store} facts={FACTS} />);
    await screen.findByText('203.0.113.7');
    expect(container.querySelector('[class*="container-type:size"]')).not.toBeNull();
    expect(container.querySelector('[class*="@container(max-height"]')).not.toBeNull();
  });

  it('4x2 keeps the rows that fit whole and hides the rest, from the last', async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(70);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: 100, height: this.getAttribute('data-slot') === 'item' ? 33 : 20 } as DOMRect;
    });
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x2')} client={client} store={store} facts={FACTS} />);
    await screen.findByText('203.0.113.7');
    const rows = Array.from(document.querySelectorAll('[data-slot="item"]'));
    expect(rows.map((row) => row.hasAttribute('hidden'))).toEqual([false, false, true]);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cuts a value that is too wide with an ellipsis: the text sits in its own truncating element inside the flex title', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('4x2')} client={client} store={store} facts={FACTS} />);
    const value = await screen.findByText('Iraq · Baghdad');
    expect(value.tagName).toBe('SPAN');
    expect(value).toHaveClass('truncate');
  });

  it('4x6 leaves the headers table out when under its heading and two rows would show below the facts', async () => {
    const boxes = { area: 350, facts: 300 };
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const height =
        this.className.startsWith('flex flex-col') && this.closest('[data-slot="scroll-area"]')
          ? boxes.facts
          : this.getAttribute('data-slot') === 'scroll-area' && this.className.includes('flex-1')
            ? boxes.area
            : 20;
      return { width: 200, height } as DOMRect;
    });
    const { client, store } = setup();
    const { unmount } = render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    await screen.findByText('203.0.113.7');
    expect(screen.queryByRole('region', { name: 'Sent with every request' })).toBeNull();
    unmount();
    boxes.area = 450;
    render(<InternetCard box={boxOf('4x6')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByRole('region', { name: 'Sent with every request' })).toBeInTheDocument();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    [200, 'text-lg'],
    [140, 'text-sm'],
  ])('on a line %i px wide the address is drawn as %s', async (width, size) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width, height: 20 } as DOMRect);
    const { client, store } = setup();
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toHaveClass(size);
    vi.restoreAllMocks();
  });

  it('3x2 with 40 px squares: an IPv4 address steps down and gives up the copy button before it is cut', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 104, height: 20 } as DOMRect);
    const { client, store } = setup();
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    expect(await screen.findByText('203.0.113.7')).toHaveClass('text-sm');
    expect(screen.queryByRole('button', { name: 'Copy address' })).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('3x2 with 40 px squares: an IPv6 address too long for the line is cut with an ellipsis, whole in the page', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 104, height: 20 } as DOMRect);
    const ip = '2001:0db8:85a3:0000:0000:8a2e:0370:7334';
    const { client, store } = setup(answering({ ...visitorFixtureV6, ip }));
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    const address = await screen.findByText(ip);
    expect(address).toHaveClass('text-xs', 'truncate');
    expect(screen.queryByRole('button', { name: 'Copy address' })).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('drops the copy button in a narrow box', async () => {
    const { client, store } = setup();
    render(<InternetCard box={boxOf('3x2')} client={client} store={store} facts={FACTS} />);
    await screen.findByText('203.0.113.7');
    expect(screen.getByRole('button', { name: 'Copy address' }).className).toContain('[@container(max-width:7rem)]:hidden');
  });
});
