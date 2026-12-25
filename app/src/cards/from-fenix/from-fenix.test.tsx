import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardBox } from '../../platform/cards/types';
import { sendCardCommand } from '../../platform/cards/useCardCommand';
import { createServerClient, type ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { announcementsFixture } from '../../platform/server/fixtures/announcements';
import type { Announcements } from '../../platform/server/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { card } from './card';
import { FromFenixCard } from './FromFenixCard';
import { fromFenixMenu } from './menu';
import { DATA_KEY, SEEN_KEY, SEEN_VERSION } from './stored';
import ar from './words/ar.json';
import en from './words/en.json';

const words = { en, ar } as const;
type Lang = keyof typeof words;

// Thursday 22 October 2026: both fixture items are current.
const TODAY = new Date('2026-10-22T09:00:00');

function boxOf(size: string, language: Lang = 'en', extra: Partial<CardBox> = {}): CardBox {
  const [w = 1, h = 1] = size.split('x').map(Number);
  const list = words[language] as Record<string, string>;
  return { w, h, size, language, t: (key) => list[key] ?? key, options: {}, id: 'from-fenix', ...extra };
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the card definition', () => {
  it('offers 3×2, 4×2 and 4×4, is a single instance, and declares our announcements endpoint', () => {
    expect(card.sizes).toEqual([
      { w: 3, h: 2 },
      { w: 4, h: 2 },
      { w: 4, h: 4 },
    ]);
    expect(card.copies).toBeUndefined();
    expect(card.outside).toHaveLength(1);
    expect(card.outside[0]).toMatchObject({ address: 'https://fnx.tools/api/announcements' });
    expect(card.face).toBe('none');
  });

  it('has Refresh and Mark all as read rows in its menu', () => {
    const send = vi.fn();
    const rows = fromFenixMenu({ t: (key) => key, language: 'en', options: {}, id: 'from-fenix' }, { send } as never);
    for (const row of rows) if (row.type === 'item') row.onSelect();
    expect(send.mock.calls).toEqual([['refresh'], ['mark-read']]);
  });
});

describe('each size shows its own parts', () => {
  it('3x2 shows the latest announcement (the pinned one first) with the New mark, and no list', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Welcome to the new homepage')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText('A new PDF tool')).not.toBeInTheDocument();
  });

  it('4x2 lists up to three announcements', async () => {
    const items = Array.from({ length: 5 }, (_, n) => ({
      id: `n${n}`,
      date: `2026-10-0${n + 1}`,
      title: { en: `Note ${n}` },
      body: { en: 'Text' },
    }));
    const { client, store } = setup(answering({ version: 1, items }));
    render(<FromFenixCard box={boxOf('4x2')} client={client} store={store} />);
    expect(await screen.findByText('Note 4')).toBeInTheDocument();
    expect(screen.getByText('Note 3')).toBeInTheDocument();
    expect(screen.getByText('Note 2')).toBeInTheDocument();
    expect(screen.queryByText('Note 1')).not.toBeInTheDocument();
  });

  it('4x4 lists every current announcement with its text, date and link', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    expect(await screen.findByText('Welcome to the new homepage')).toBeInTheDocument();
    expect(screen.getByText('A new PDF tool')).toBeInTheDocument();
    expect(screen.getByText('Merge and split PDF files on your device.')).toBeInTheDocument();
    expect(screen.getByText('Oct 17, 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read more: A new PDF tool' })).toHaveAttribute('href', 'https://fnx.tools/bentopdf/');
  });

  it('writes the text in Arabic, with Western digits in the date', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x4', 'ar')} client={client} store={store} />);
    expect(await screen.findByText('أهلًا بك في الصفحة الرئيسية الجديدة')).toBeInTheDocument();
    expect(screen.getByText('أداة جديدة لملفات PDF')).toBeInTheDocument();
    expect(screen.getAllByText('جديد')).toHaveLength(2);
    expect(screen.getByText(/17.*2026/)).toBeInTheDocument();
  });

  it('falls back to English for a language the item has no text in', async () => {
    const only: Announcements = {
      version: 1,
      items: [{ id: 'x', date: '2026-10-20', title: { en: 'English only' }, body: { en: 'Body' } }],
    };
    const { client, store } = setup(answering(only));
    render(<FromFenixCard box={boxOf('3x2', 'ar')} client={client} store={store} />);
    expect(await screen.findByText('English only')).toBeInTheDocument();
  });
});

describe('the end date', () => {
  it('hides an item after its end date', async () => {
    const ended: Announcements = {
      version: 1,
      items: [
        { id: 'live', date: '2026-10-20', title: { en: 'Still running' }, body: { en: 'b' }, endDate: '2026-10-22' },
        { id: 'over', date: '2026-10-21', title: { en: 'Already over' }, body: { en: 'b' }, endDate: '2026-10-21' },
      ],
    };
    const { client, store } = setup(answering(ended));
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    expect(await screen.findByText('Still running')).toBeInTheDocument();
    expect(screen.queryByText('Already over')).not.toBeInTheDocument();
  });
});

describe('the unseen mark and the seen ids', () => {
  const seenOf = (store: ReturnType<typeof createDeviceStore>) => store.read<string[]>(SEEN_KEY, { version: SEEN_VERSION });

  it('shows no mark for an id already seen', async () => {
    const { client, store } = setup();
    store.write(SEEN_KEY, ['2026-10-welcome', '2026-10-pdf'], SEEN_VERSION);
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
    expect(screen.queryByText('New')).not.toBeInTheDocument();
    expect(screen.queryByText('Mark all as read')).not.toBeInTheDocument();
  });

  it('opening a link marks that item as seen', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    const link = await screen.findByRole('link', { name: 'Read more: A new PDF tool' });
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(seenOf(store)).toEqual(['2026-10-pdf']);
    expect(screen.getAllByText('New')).toHaveLength(1);
  });

  it('Mark all as read marks every current item, and the menu command does the same', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    expect(seenOf(store)).toEqual(['2026-10-welcome', '2026-10-pdf']);
    expect(screen.queryByText('New')).not.toBeInTheDocument();
  });

  it('the menu command marks all as read', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
    sendCardCommand('from-fenix', 'mark-read');
    expect(seenOf(store)).toEqual(['2026-10-welcome', '2026-10-pdf']);
  });

  it('forgets seen ids the server no longer lists', async () => {
    const { client, store } = setup();
    store.write(SEEN_KEY, ['2026-10-welcome', 'removed-long-ago'], SEEN_VERSION);
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    expect(seenOf(store)).toEqual(['2026-10-welcome', '2026-10-pdf']);
  });
});

describe('the empty state, the kept data and the preview', () => {
  it('says there is nothing new when no item is current', async () => {
    const { client, store } = setup(answering({ version: 1, items: [] }));
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Nothing new')).toBeInTheDocument();
  });

  it('keeps the last answer under card.from-fenix.data', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
    expect(store.read(DATA_KEY, { version: ENDPOINTS.announcements.version })).toEqual(announcementsFixture);
  });

  it('shows the kept answer and "Could not update" when the server is down', async () => {
    const { store } = setup();
    store.write(DATA_KEY, announcementsFixture, ENDPOINTS.announcements.version);
    // two hours later by the client's clock, so the kept answer is old enough to ask again
    const client = createServerClient({ store, base: 'https://server.test/api', fetcher: down, now: () => Date.now() + 7_200_000 });
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    expect(await screen.findByText('Could not update')).toBeInTheDocument();
    expect(screen.getByText('Welcome to the new homepage')).toBeInTheDocument();
  });

  it('says the announcements are not available when the server is down and nothing was kept', async () => {
    const { client, store } = setup(down);
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Announcements are not available right now')).toBeInTheDocument();
  });

  it('in a built site with no server address, shows no sample announcement and no request is made', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const store = createDeviceStore(createMemoryBackend());
    const client = createServerClient({ store, base: '', fixtures: false, fetcher });
    render(<FromFenixCard box={boxOf('3x2')} client={client} store={store} />);
    expect(await screen.findByText('Announcements are not available right now')).toBeInTheDocument();
    expect(screen.queryByText('Welcome to the new homepage')).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('draws the fixture in a preview and asks the server for nothing', () => {
    const client: ServerClient = { call: vi.fn(), getCached: vi.fn() };
    render(<FromFenixCard box={boxOf('4x4', 'en', { preview: true })} client={client} store={createDeviceStore(createMemoryBackend())} />);
    expect(screen.getByText('Welcome to the new homepage')).toBeInTheDocument();
    expect(client.getCached).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });
});

describe('from Fenix card: its own design under each surface', () => {
  const draw = async (surface?: CardBox['surface'], surfaceColor?: string) => {
    const { client, store } = setup();
    const { container } = render(<FromFenixCard box={boxOf('3x2', 'en', { surface, surfaceColor })} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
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
  });

  it('Colour fills the tile with the picked colour', async () => {
    const frame = await draw('color', 'rgb(1, 2, 3)');
    expect(frame?.getAttribute('data-surface')).toBe('colour');
    expect(frame?.getAttribute('style')).toContain('rgb(1, 2, 3)');
  });

  it('Solid leaves the frame to the platform’s Card', async () => {
    const { client, store } = setup();
    const { container } = render(<FromFenixCard box={boxOf('3x2', 'en', { surface: 'solid' })} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
    expect(container.querySelector('[data-part="frame"]')).toBeNull();
  });
});

describe('fitting its box', () => {
  it('4x2 gives the mark its own room: the row does not wrap and the title takes two lines before it yields to it', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x2')} client={client} store={store} />);
    const title = await screen.findByText('Welcome to the new homepage');
    expect(title).toHaveClass('line-clamp-2');
    expect(title).not.toHaveClass('truncate');
    expect(title.closest('[data-slot="item"]')).toHaveClass('flex-nowrap');
  });

  it('4x4 puts the mark on the date line and lets the text use the full width', async () => {
    const { client, store } = setup();
    render(<FromFenixCard box={boxOf('4x4')} client={client} store={store} />);
    const body = await screen.findByText('Pick your tools and arrange the page as you like.');
    const first = body.closest('[data-slot="item-content"]');
    expect(first).toHaveTextContent('New');
    expect(body.className).toContain('line-clamp-3');
  });

  it.each(['3x2', '4x2', '4x4'])('%s measures its own box so a small one drops parts by its size', async (size) => {
    const { client, store } = setup();
    const { container } = render(<FromFenixCard box={boxOf(size)} client={client} store={store} />);
    await screen.findByText('Welcome to the new homepage');
    expect(container.querySelector('[class*="container-type:size"]')).not.toBeNull();
    expect(container.querySelector('[class*="@container(max-"]')).not.toBeNull();
  });
});
