import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CardFolder, defineCard } from '../../platform/cards/types';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { HomePage } from '../home/HomePage';

const folders: CardFolder[] = [
  {
    folder: 'probe',
    spec: defineCard({
      id: 'probe',
      nameKey: 'card.probe.name',
      sizes: [{ w: 6, h: 2 }],
      startSize: { w: 6, h: 2 },
      outside: [],
      copies: {},
      options: { version: 1, defaults: { shown: 1 } },
      menu: (box, tools) => [
        { type: 'item', id: 'ping', label: box.t('card.probe.ping'), onSelect: () => tools.send('ping') },
        ...(tools.target.href ? [{ type: 'item' as const, id: 'site', label: 'Edit site…', onSelect: () => tools.openOptions?.() }] : []),
      ],
      render: () => (
        <div data-testid="probe">
          <input aria-label="field" />
          <a href="https://example.org/page">Example page</a>
          <span>plain words</span>
        </div>
      ),
    }),
    words: {
      en: { 'card.probe.name': 'Probe', 'card.probe.ping': 'Ping the probe' },
      ar: { 'card.probe.name': 'مسبار', 'card.probe.ping': 'نبّه المسبار' },
    },
  },
];

function mount(preferred: string[] = ['en'], list: CardFolder[] = folders) {
  const store = createDeviceStore(createMemoryBackend());
  // the first-visit step and the homepage offer would open over the page; these tests are about the page
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <HomePage folders={list} store={store} preferred={preferred} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
  return store;
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1280);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('The right-click menu', () => {
  it('opens our menu on empty page space, with the page rows', async () => {
    mount();
    await screen.findByTestId('probe');
    // fireEvent returns false when the page prevented the browser's own menu
    expect(fireEvent.contextMenu(screen.getByRole('heading', { name: 'fnx.tools' }))).toBe(false);
    const menu = await screen.findByRole('menu');
    for (const name of ['Add a widget', 'Settings…', 'Background…']) expect(within(menu).getByRole('menuitem', { name })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Edit layout' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Dark and light' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Language' })).toBeTruthy();
  });

  it('leaves the browser menu to text fields, to selected text and to Shift + right click', async () => {
    mount();
    const field = await screen.findByLabelText('field');
    expect(fireEvent.contextMenu(field)).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();

    expect(fireEvent.contextMenu(screen.getByText('plain words'), { shiftKey: true, button: 2 })).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();

    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'plain' } as Selection);
    expect(fireEvent.contextMenu(screen.getByText('plain words'))).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows a widget its common rows around its own, and Remove offers Undo', async () => {
    const store = mount();
    fireEvent.contextMenu(await screen.findByText('plain words'));
    const menu = await screen.findByRole('menu');
    const rows = within(menu)
      .getAllByRole('menuitem')
      .map((row) => row.textContent);
    expect(rows).toEqual(['Options…', 'Ping the probe', 'Background style', 'Duplicate', 'Remove']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Remove' }));
    await waitFor(() => expect(store.read<string[]>('grid.hidden', { version: 1 })).toEqual(['probe']));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(store.read<string[]>('grid.hidden', { version: 1 })).toEqual([]));
  });

  it("still opens the menu, without the card's own rows, when the card's menu throws", async () => {
    const [probe] = folders;
    if (!probe) throw new Error('no probe card');
    const broken: CardFolder = {
      ...probe,
      spec: defineCard({
        id: 'probe',
        nameKey: 'card.probe.name',
        sizes: [{ w: 6, h: 2 }],
        startSize: { w: 6, h: 2 },
        outside: [],
        copies: {},
        options: { version: 1, defaults: { shown: 1 } },
        menu: () => {
          throw new Error('odd stored options');
        },
        render: () => <span>plain words</span>,
      }),
    };
    mount(['en'], [broken]);
    fireEvent.contextMenu(await screen.findByText('plain words'));
    const menu = await screen.findByRole('menu');
    const rows = within(menu)
      .getAllByRole('menuitem')
      .map((row) => row.textContent);
    expect(rows).toEqual(['Options…', 'Background style', 'Duplicate', 'Remove']);
  });

  it('puts Open in new tab and Copy link first on a link, ahead of the widget rows', async () => {
    mount();
    fireEvent.contextMenu(await screen.findByRole('link', { name: 'Example page' }));
    const menu = await screen.findByRole('menu');
    const rows = within(menu)
      .getAllByRole('menuitem')
      .map((row) => row.textContent);
    expect(rows.slice(0, 4)).toEqual(['Open in new tab', 'Copy link', 'Options…', 'Ping the probe']);
    expect(rows).toContain('Edit site…');
  });

  it('sets the widget background from the Background style submenu', async () => {
    const store = mount();
    fireEvent.contextMenu(await screen.findByText('plain words'));
    const trigger = await screen.findByRole('menuitem', { name: 'Background style' });
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Solid' }));
    await waitFor(() => expect(store.read<string>('card.probe.surface', { version: 2 })).toBe('solid'));
  });

  it('leaves out the backgrounds the card does not have', async () => {
    const [probe] = folders;
    if (!probe) throw new Error('no probe card');
    const bare: CardFolder = {
      ...probe,
      spec: defineCard({
        id: 'probe',
        nameKey: 'card.probe.name',
        sizes: [{ w: 6, h: 2 }],
        startSize: { w: 6, h: 2 },
        outside: [],
        copies: {},
        options: { version: 1, defaults: { shown: 1 } },
        withoutSurfaces: ['transparent', 'color'],
        render: () => <span>bare words</span>,
      }),
    };
    mount(['en'], [bare]);
    fireEvent.contextMenu(await screen.findByText('bare words'));
    fireEvent.keyDown(await screen.findByRole('menuitem', { name: 'Background style' }), { key: 'ArrowRight' });
    await screen.findByRole('menuitemradio', { name: 'Solid' });
    expect(screen.getAllByRole('menuitemradio').map((row) => row.textContent)).toEqual(['Default', 'Solid']);
  });

  it('is drawn in Arabic, with Arabic words for the rows', async () => {
    mount(['ar']);
    fireEvent.contextMenu(await screen.findByText('plain words'));
    const menu = await screen.findByRole('menu');
    expect(await within(menu).findByRole('menuitem', { name: 'نبّه المسبار' })).toBeTruthy();
    expect(await within(menu).findByRole('menuitem', { name: 'الخيارات…' })).toBeTruthy();
  });

  it('stays out of the way while the layout is edited: a held handle drags the card and opens no menu', async () => {
    const store = mount();
    await screen.findByTestId('probe');
    // a long press on touch opens the menu outside edit mode (so the check below would see one if it opened)
    fireEvent.pointerDown(screen.getByTestId('probe'), { pointerType: 'touch', pointerId: 1, button: 0 });
    expect(await screen.findByRole('menu', {}, { timeout: 1500 })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
    const handle = await screen.findByRole('button', { name: /Move Probe/ });
    const card = handle.closest('[data-card-id="probe"]') as HTMLElement;
    const before = card.style.transform;
    fireEvent.pointerDown(handle, { pointerType: 'touch', pointerId: 2, button: 0, clientX: 100, clientY: 100 });
    await new Promise((done) => setTimeout(done, 900));
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.pointerMove(handle, { pointerType: 'touch', pointerId: 2, clientX: 500, clientY: 100 });
    fireEvent.pointerUp(handle, { pointerType: 'touch', pointerId: 2, clientX: 500, clientY: 100 });
    await waitFor(() => expect(card.style.transform).not.toBe(before));
    expect(JSON.stringify(store.read('grid.homes', { version: 7 }))).toContain('"probe"');
    expect(fireEvent.contextMenu(handle)).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
