import { DeviceCapabilitiesProvider, FenixAppProvider, TooltipProvider } from '@fenix/ui';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { card as stripCard } from '../../platform/cards/fixtures/strip/card';
import stripAr from '../../platform/cards/fixtures/strip/words/ar.json';
import stripEn from '../../platform/cards/fixtures/strip/words/en.json';
import type { CardFolder } from '../../platform/cards/types';
import { extensionBridge } from '../../platform/extension/bridge';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { usage } from '../../platform/usage/usage';
import { HomePage } from './HomePage';

const folders: CardFolder[] = [{ folder: 'strip', spec: stripCard, words: { en: stripEn, ar: stripAr } }];

function mount(store = createDeviceStore(createMemoryBackend())) {
  store.write('welcome.done', true, 1);
  store.write('home.offer', { done: true }, 1);
  render(
    <FenixAppProvider brand="fenix" style="soft">
      <DeviceCapabilitiesProvider>
        <TooltipProvider>
          <HomePage folders={folders} store={store} preferred={['en']} />
        </TooltipProvider>
      </DeviceCapabilitiesProvider>
    </FenixAppProvider>,
  );
  return store;
}

function spies(extensionAnswers: boolean) {
  vi.spyOn(extensionBridge, 'hello').mockResolvedValue(
    extensionAnswers ? { ok: true, data: { extensionVersion: '1.0.0', browser: 'chrome' } } : { ok: false, reason: 'no-extension' },
  );
  return {
    home: vi.spyOn(usage, 'homeOpened').mockImplementation(() => undefined),
    installed: vi.spyOn(usage, 'extensionInstalled').mockImplementation(() => undefined),
    added: vi.spyOn(usage, 'widgetAdded').mockImplementation(() => undefined),
    removed: vi.spyOn(usage, 'widgetRemoved').mockImplementation(() => undefined),
  };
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
  window.history.replaceState(null, '', '/');
});

describe('the home counts its opening', () => {
  it('counts a normal open once, with no extension and no home mark', async () => {
    const counted = spies(false);
    mount();
    await waitFor(() => expect(counted.home).toHaveBeenCalledTimes(1));
    expect(counted.home).toHaveBeenCalledWith('normal');
    expect(counted.installed).not.toHaveBeenCalled();
  });

  it('counts "home" when the page was opened at ?home=1', async () => {
    window.history.replaceState(null, '', '/?home=1');
    const counted = spies(false);
    mount();
    await waitFor(() => expect(counted.home).toHaveBeenCalledExactlyOnceWith('home'));
  });

  it('counts "extension" and the extension itself when the extension answers, even at ?home=1', async () => {
    window.history.replaceState(null, '', '/?home=1');
    const counted = spies(true);
    mount();
    await waitFor(() => expect(counted.home).toHaveBeenCalledExactlyOnceWith('extension'));
    expect(counted.installed).toHaveBeenCalled();
  });

  it('counts once however often the page redraws', async () => {
    const counted = spies(false);
    const store = mount();
    await waitFor(() => expect(counted.home).toHaveBeenCalledTimes(1));
    store.write('language', 'ar', 1);
    await screen.findByRole('button', { name: 'الإعدادات' });
    expect(counted.home).toHaveBeenCalledTimes(1);
  });
});

describe('the home counts widgets added and removed', () => {
  it('counts a widget removed from its options, and a widget added from the gallery, by the card id', async () => {
    const counted = spies(false);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit layout' }));
    fireEvent.click((await screen.findAllByRole('button', { name: /options/i }))[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(counted.removed).toHaveBeenCalledExactlyOnceWith('strip'));

    fireEvent.click(screen.getByRole('button', { name: 'Add a widget' }));
    const gallery = await screen.findByRole('dialog');
    fireEvent.click(within(gallery).getByRole('button', { name: /new strip/i }));
    await waitFor(() => expect(counted.added).toHaveBeenCalledExactlyOnceWith('strip'));
  });
});
