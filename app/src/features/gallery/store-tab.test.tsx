import { Blob as NodeBlob } from 'node:buffer';
import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { card as storeWidgetCard } from '../../cards/store-widget/card';
import storeWidgetAr from '../../cards/store-widget/words/ar.json';
import storeWidgetEn from '../../cards/store-widget/words/en.json';
import { card as sampleCard } from '../../platform/cards/fixtures/sample/card';
import sampleAr from '../../platform/cards/fixtures/sample/words/ar.json';
import sampleEn from '../../platform/cards/fixtures/sample/words/en.json';
import type { CardFolder } from '../../platform/cards/types';
import { type CardSettings, useCardSettings } from '../../platform/cards/useCardSettings';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { createStoreClient } from '../../platform/widgets/client';
import type { FileArea } from '../../platform/widgets/fileKeeper';
import { sha256Hex } from '../../platform/widgets/fingerprint';
import fixture from '../../platform/widgets/fixtures/store.json';
import { BETA_KEY, BETA_VERSION } from '../../platform/widgets/useBetaChoice';
import widgetFilesEn from '../../platform/widgets/words/en.json';
import { StoreTab } from './StoreTab';
import { reportAddress } from './storeTab';
import type { StoreTabDeps } from './useStoreTab';
import { WidgetGallery } from './WidgetGallery';

const folders: CardFolder[] = [
  { folder: 'store-widget', spec: storeWidgetCard, words: { en: storeWidgetEn, ar: storeWidgetAr } },
  { folder: 'sample', spec: sampleCard, words: { en: sampleEn, ar: sampleAr } },
];

const CODE = 'widget code';
const PRIVATE_FILE = `/*! fnx-widget ${JSON.stringify({
  id: 'my-widget',
  name: { en: 'My widget', ar: 'أداتي' },
  author: 'Me Myself',
  sizes: [{ w: 2, h: 2 }],
  outside: [{ address: 'https://api.example.com', reason: { en: 'Reads data', ar: 'يقرأ بيانات' }, when: 'On open' }],
  storage: 'none',
  version: '1.0.0',
  entry: 'dist/widget.js',
  words: { en: {}, ar: {} },
})} */\nconsole.log(1);`;

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

let listing: unknown;
beforeAll(async () => {
  const sha = await sha256Hex(bytesOf(CODE));
  const copy = structuredClone(fixture);
  for (const widget of copy.widgets) {
    for (const entry of [widget.stable, widget.beta]) if (entry) entry.sha256 = sha;
    for (const version of widget.versions) version.sha256 = sha;
  }
  listing = copy;
});

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

function memoryFiles(): FileArea {
  const all = new Map<string, Blob>();
  let next = 0;
  return {
    put: async (blob) => {
      next += 1;
      all.set(`f${next}`, blob);
      return `f${next}`;
    },
    get: async (id) => all.get(id),
    remove: async (id) => void all.delete(id),
  };
}

function world(fail = false) {
  const store = createDeviceStore(createMemoryBackend());
  const fetcher = vi.fn(async (address: RequestInfo | URL) => {
    if (fail) throw new TypeError('offline');
    const url = String(address);
    if (url.endsWith('/store.json')) return new Response(JSON.stringify(listing));
    if (url.includes('example.com')) return new Response(PRIVATE_FILE);
    if (url.endsWith('.js')) return new Response(bytesOf(CODE));
    return new Response('', { status: 404 });
  });
  const send = fetcher as unknown as typeof fetch;
  const deps: StoreTabDeps = {
    client: createStoreClient({ fetcher: send, store }),
    keeper: { fetcher: send, store, files: memoryFiles() },
    store,
  };
  return { store, fetcher, deps };
}

let current: CardSettings | undefined;
const settings = () => {
  if (!current) throw new Error('not rendered');
  return current;
};

function TabHarness({ store, deps, onAdded }: { store: DeviceStore; deps: StoreTabDeps; onAdded?: (id: string) => void }) {
  current = useCardSettings(folders, store, 'en');
  return (
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <StoreTab settings={current} language="en" query="" onAdded={onAdded} deps={deps} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>
  );
}

function showTab(onAdded?: (id: string) => void, fail = false) {
  const made = world(fail);
  render(<TabHarness store={made.store} deps={made.deps} onAdded={onAdded} />);
  return made;
}

const tile = (key: string) => screen.findByTestId(`store-tile-${key}`);

afterEach(() => {
  cleanup();
  current = undefined;
  vi.unstubAllGlobals();
});

describe('the Store tab', () => {
  it('shows only Stable until Show Beta widgets is on, then Beta with its label and addresses', async () => {
    const { store } = showTab();
    await tile('gpa-calculator@1.2.0');
    expect(store.read(BETA_KEY, { version: BETA_VERSION })).toBeUndefined();
    expect(screen.queryByTestId('store-tile-campus-weather@0.4.0')).toBeNull();
    expect(screen.queryByTestId('store-tile-gpa-calculator@1.3.0')).toBeNull();

    fireEvent.click(screen.getByRole('switch', { name: 'Show Beta widgets' }));
    const beta = await tile('campus-weather@0.4.0');
    expect(within(beta).getByText('Beta: not reviewed')).toBeTruthy();
    expect(within(beta).getByText('https://api.open-meteo.com')).toBeTruthy();
    expect(within(beta).getByText('fnx-tech')).toBeTruthy();
    expect(screen.getByTestId('store-tile-gpa-calculator@1.3.0')).toBeTruthy();
    expect(store.read(BETA_KEY, { version: BETA_VERSION })).toBe(true);
  });

  it('makes no request for a widget file when the tab opens', async () => {
    const { fetcher } = showTab();
    await tile('gpa-calculator@1.2.0');
    const addresses = fetcher.mock.calls.map((call) => String(call[0]));
    expect(addresses).toEqual(['https://fnx.tools/widgets/store.json']);
  });

  it('Add puts a copy on the page and reports its id for Undo', async () => {
    const onAdded = vi.fn();
    showTab(onAdded);
    await tile('gpa-calculator@1.2.0');
    fireEvent.click(screen.getByRole('button', { name: 'Add GPA calculator' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    const id = onAdded.mock.calls[0]?.[0] as string;
    const made = settings().entries.find((entry) => entry.id === id);
    expect(made?.cardId).toBe('store-widget');
    expect(made?.onPage).toBe(true);
    await waitFor(() =>
      expect(settings().storedOptions(id)).toMatchObject({ id: 'gpa-calculator', from: 'store', version: '1.2.0', tier: 'stable' }),
    );
    await waitFor(() => expect(within(screen.getByTestId('store-tile-gpa-calculator@1.2.0')).getByText('Added')).toBeTruthy());
  });

  it('shows Added only on the tile of the channel that was added, not on the other channel of the same widget', async () => {
    const onAdded = vi.fn();
    showTab(onAdded);
    await tile('gpa-calculator@1.2.0');
    fireEvent.click(screen.getByRole('button', { name: 'Add GPA calculator' }));
    await waitFor(() => expect(within(screen.getByTestId('store-tile-gpa-calculator@1.2.0')).getByText('Added')).toBeTruthy());
    fireEvent.click(screen.getByRole('switch', { name: 'Show Beta widgets' }));
    const beta = await tile('gpa-calculator@1.3.0');
    expect(within(beta).queryByText('Added')).toBeNull();
    expect(within(beta).getByRole('button', { name: 'Add GPA calculator' })).toBeTruthy();
    expect(within(screen.getByTestId('store-tile-gpa-calculator@1.2.0')).getByText('Added')).toBeTruthy();
  });

  it('Add shows the storage problem when keeping the file throws', async () => {
    const made = world();
    const broken = {
      ...made.store,
      read: () => {
        throw new Error('storage is gone');
      },
    } as unknown as DeviceStore;
    render(<TabHarness store={made.store} deps={{ ...made.deps, keeper: { ...made.deps.keeper, store: broken } }} />);
    await tile('gpa-calculator@1.2.0');
    fireEvent.click(screen.getByRole('button', { name: 'Add GPA calculator' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('GPA calculator');
    expect(alert.textContent).toContain(widgetFilesEn['widgetFiles.storage']);
    expect(settings().entries.some((entry) => entry.cardId === 'store-widget' && entry.onPage)).toBe(false);
  });

  it('a collection filters the list', async () => {
    showTab();
    await tile('old-timer@2.0.1');
    fireEvent.click(screen.getByRole('radio', { name: 'UoT CS' }));
    await waitFor(() => expect(screen.queryByTestId('store-tile-old-timer@2.0.1')).toBeNull());
    expect(screen.getByTestId('store-tile-gpa-calculator@1.2.0')).toBeTruthy();
  });

  it('Add from link and Add from file show the warning before the Add button works', async () => {
    const onAdded = vi.fn();
    showTab(onAdded);
    await tile('gpa-calculator@1.2.0');

    fireEvent.click(screen.getByRole('button', { name: 'Add from file' }));
    const fileDialog = await screen.findByRole('dialog', { name: 'Add from file' });
    expect(within(fileDialog).getByText('Not reviewed by Fenix')).toBeTruthy();
    expect(within(fileDialog).queryByRole('button', { name: 'Add' })).toBeNull();
    fireEvent.click(within(fileDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add from file' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Add from link' }));
    const linkDialog = await screen.findByRole('dialog', { name: 'Add from link' });
    expect(within(linkDialog).getByText('Not reviewed by Fenix')).toBeTruthy();
    expect(within(linkDialog).queryByRole('button', { name: 'Add' })).toBeNull();
    fireEvent.change(within(linkDialog).getByRole('textbox', { name: 'Link to the widget file' }), {
      target: { value: 'https://example.com/w.js' },
    });
    fireEvent.click(within(linkDialog).getByRole('button', { name: 'Read the widget' }));

    expect(await within(linkDialog).findByText('Made by Me Myself')).toBeTruthy();
    expect(within(linkDialog).getByText('https://api.example.com')).toBeTruthy();
    expect(onAdded).not.toHaveBeenCalled();
    fireEvent.click(within(linkDialog).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    const id = onAdded.mock.calls[0]?.[0] as string;
    await waitFor(() => expect(settings().storedOptions(id)).toMatchObject({ id: 'my-widget', from: 'link', fileId: 'f1' }));
  });

  it('a failed list shows the kept copy and its age', async () => {
    const good = world();
    const savedAt = Date.now() - 5 * 60_000;
    const store = createDeviceStore(createMemoryBackend(), { now: () => savedAt });
    await createStoreClient({ fetcher: good.fetcher as unknown as typeof fetch, store, now: () => savedAt }).load();
    const failing = world(true);
    render(
      <TabHarness
        store={store}
        deps={{
          client: createStoreClient({ fetcher: failing.fetcher as unknown as typeof fetch, store }),
          keeper: failing.deps.keeper,
          store,
        }}
      />,
    );
    await tile('gpa-calculator@1.2.0');
    expect(await screen.findByText(/Showing the saved list, updated 5 min ago/)).toBeTruthy();
  });

  it('the Report link carries the widget id and version', async () => {
    showTab();
    const found = await tile('gpa-calculator@1.2.0');
    const link = within(found).getByRole('link', { name: 'Report this widget' });
    expect(link.getAttribute('href')).toBe(reportAddress('gpa-calculator', '1.2.0'));
    const query = new URL(link.getAttribute('href') ?? '').searchParams;
    expect(query.get('template')).toBe('report-widget.yml');
    expect(query.get('widget-id')).toBe('gpa-calculator');
    expect(query.get('version')).toBe('1.2.0');
  });

  it('shows a list that cannot be read and was never kept as needing a connection, while the device is offline', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    showTab(undefined, true);
    expect(await screen.findByText('The store needs a connection the first time')).toBeTruthy();
    online.mockRestore();
  });

  it('says the store is not answering, and blames no connection, while the device is online', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    showTab(undefined, true);
    expect(await screen.findByText('The store is not answering')).toBeTruthy();
    expect(screen.queryByText('The store needs a connection the first time')).toBeNull();
    online.mockRestore();
  });

  it('a widget the visitor added shows in Your widgets with its tier and can be deleted after a confirmation', async () => {
    showTab();
    await tile('gpa-calculator@1.2.0');
    let id = '';
    act(() => {
      id = settings().addCopy('store-widget') ?? '';
    });
    act(() => {
      settings().setOptions(id, {
        id: 'campus-weather',
        from: 'store',
        version: '0.4.0',
        tier: 'beta',
        file: 'campus-weather/0.4.0.js',
        sha256: '',
        fileId: '',
        settings: {},
        info: { name: { en: 'Campus weather', ar: 'طقس' }, author: 'A. Student', sizes: [{ w: 3, h: 2 }], outside: [] },
        withdrawn: '',
      });
    });
    const row = await screen.findByTestId(`store-yours-${id}`);
    expect(within(row).getByText('Campus weather')).toBeTruthy();
    expect(within(row).getByText('Beta')).toBeTruthy();

    fireEvent.click(within(row).getByRole('button', { name: 'Delete Campus weather' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Delete this widget for good?')).toBeTruthy();
    await act(async () => fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' })));
    expect(settings().entries.some((entry) => entry.id === id)).toBe(false);
    expect(screen.queryByTestId(`store-yours-${id}`)).toBeNull();
  });
});

describe('the gallery with the Store tab', () => {
  it('leaves the empty added-widget card out of the Widgets tab and opens the Store tab only on a click', async () => {
    const made = world();
    function Gallery() {
      current = useCardSettings(folders, made.store, 'en');
      return (
        <DeviceCapabilitiesProvider>
          <TooltipProvider>
            <WidgetGallery open onOpenChange={() => {}} settings={current} language="en" t={(key) => key} storeDeps={made.deps} />
          </TooltipProvider>
        </DeviceCapabilitiesProvider>
      );
    }
    render(<Gallery />);
    expect(screen.getByTestId('gallery-tile-sample')).toBeTruthy();
    expect(screen.queryByTestId('gallery-tile-store-widget')).toBeNull();
    expect(screen.queryByTestId('gallery-new-store-widget')).toBeNull();
    expect(made.fetcher).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Store' }));
    await tile('gpa-calculator@1.2.0');
    expect(made.fetcher).toHaveBeenCalledTimes(1);
  });
});
