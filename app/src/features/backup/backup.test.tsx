import { DeviceCapabilitiesProvider, TooltipProvider } from '@fenix/ui';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../../platform/store/createDeviceStore';
import { createMemoryBackend } from '../../platform/store/createMemoryBackend';
import { PRIVATE_KEYS } from '../../platform/store/snapshot';
import { BackupSettings } from './BackupSettings';

const fresh = () => createDeviceStore(createMemoryBackend());

function show(store = fresh(), reload: () => void = () => {}, locale = 'en', showCloud = true) {
  return render(
    <DeviceCapabilitiesProvider>
      <TooltipProvider>
        <BackupSettings store={store} reload={reload} locale={locale} showCloud={showCloud} />
      </TooltipProvider>
    </DeviceCapabilitiesProvider>,
  );
}

const readBlob = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

let saved: Promise<string> | undefined;
let savedName = '';

beforeEach(() => {
  saved = undefined;
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    saved = readBlob(blob as Blob);
    return 'blob:backup';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    savedName = this.download;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function pickFile(container: HTMLElement, text: string) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file input');
  fireEvent.change(input, { target: { files: [new File([text], 'fnx.json', { type: 'application/json' })] } });
}

describe('backup settings', () => {
  it('draws the Cloud backup part only when a server can answer; saving to a file stays', () => {
    show(fresh(), () => {}, 'en', false);
    expect(screen.queryByText('Cloud backup')).toBeNull();
    expect(screen.queryByText('Send me a code')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save to a file' })).toBeInTheDocument();
    cleanup();
    show(fresh(), () => {}, 'en', true);
    expect(screen.getByText('Cloud backup')).toBeInTheDocument();
  });

  it('keeps the private switch off, and leaves private items out of the saved file', async () => {
    const store = fresh();
    store.write('language', 'ar', 1);
    for (const key of PRIVATE_KEYS) store.write(key, 'private', 1);
    show(store);
    const switches = await screen.findAllByRole('switch');
    expect(switches.map((item) => item.getAttribute('aria-checked'))).toEqual(['false', 'false']);

    fireEvent.click(screen.getByRole('button', { name: 'Save to a file' }));
    await waitFor(() => expect(saved).toBeDefined());
    const text = (await saved) ?? '';
    expect(savedName).toMatch(/^fnx-settings-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(text).values.map((item: { key: string }) => item.key)).toEqual(['language']);
  });

  it('keeps the file address alive after the click and frees it later', async () => {
    const timers = vi.spyOn(window, 'setTimeout');
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Save to a file' }));
    await waitFor(() => expect(saved).toBeDefined());
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    const later = timers.mock.calls.filter(([, delay]) => typeof delay === 'number' && delay >= 1000);
    expect(later.length).toBeGreaterThan(0);
    for (const [run] of later) if (typeof run === 'function') run();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:backup');
  });

  it('shows the size and warns over 25 MB', async () => {
    const store = fresh();
    store.write('small', 'x', 1);
    show(store);
    expect(await screen.findByText(/File size/)).toBeInTheDocument();
    expect(screen.queryByText(/over the 25 MB limit/)).not.toBeInTheDocument();
    cleanup();

    const big = fresh();
    big.write('big', 'x'.repeat(26 * 1024 * 1024), 1);
    show(big);
    expect(await screen.findByText(/over the 25 MB limit/)).toBeInTheDocument();
  });

  describe('the file size', () => {
    const sizeOf = () => screen.getByText(/File size/).textContent ?? '';
    const stubWatcher = () => {
      const watchers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
            watchers.push(callback);
          }
          observe() {}
          disconnect() {}
        },
      );
      return watchers;
    };

    it('is worked out again when a key it holds changes while the section is open', async () => {
      const store = fresh();
      store.write('small', 'x', 1);
      show(store);
      await screen.findByText(/File size/);
      const before = sizeOf();
      for (let n = 0; n < 5; n += 1) store.write('small', 'y'.repeat(2000 * (n + 1)), 1);
      await waitFor(() => expect(sizeOf()).not.toBe(before));
      expect(sizeOf()).toContain('KB');
    });

    it('is worked out again when the section comes into view', async () => {
      const watchers = stubWatcher();
      const store = fresh();
      store.write('small', 'x', 1);
      show(store);
      await screen.findByText(/File size/);
      const before = sizeOf();
      store.write('later', 'z'.repeat(5000), 1);
      expect(sizeOf()).toBe(before);
      act(() => {
        for (const watcher of watchers) watcher([{ isIntersecting: true }]);
      });
      await waitFor(() => expect(sizeOf()).not.toBe(before));
    });
  });

  it('restores a saved file after the visitor confirms, then reloads', async () => {
    const source = fresh();
    source.write('language', 'ar', 1);
    source.write('look.mode', { mode: 'dark' }, 1);
    const first = show(source);
    fireEvent.click(await screen.findByRole('button', { name: 'Save to a file' }));
    await waitFor(() => expect(saved).toBeDefined());
    const text = (await saved) ?? '';
    first.unmount();

    const target = fresh();
    target.write('language', 'en', 1);
    const reload = vi.fn();
    const { container } = show(target, reload);
    await pickFile(container, text);
    expect(await screen.findByText('Restore these settings?')).toBeInTheDocument();
    expect(screen.getByText('New: 1')).toBeInTheDocument();
    expect(screen.getByText('Changed: 1')).toBeInTheDocument();
    expect(target.read('language', { version: 1 })).toBe('en');

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(target.read('language', { version: 1 })).toBe('ar');
    expect(target.read('look.mode', { version: 1 })).toEqual({ mode: 'dark' });
  });

  it('changes nothing when the visitor cancels', async () => {
    const source = fresh();
    source.write('language', 'ar', 1);
    const first = show(source);
    fireEvent.click(await screen.findByRole('button', { name: 'Save to a file' }));
    await waitFor(() => expect(saved).toBeDefined());
    const text = (await saved) ?? '';
    first.unmount();

    const target = fresh();
    const reload = vi.fn();
    const { container } = show(target, reload);
    await pickFile(container, text);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Restore these settings?')).not.toBeInTheDocument());
    expect(target.keys()).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it('says why a bad file is refused and changes nothing', async () => {
    const target = fresh();
    target.write('keep', 'me', 1);
    const reload = vi.fn();
    const { container } = show(target, reload);
    await pickFile(container, '{"not":"a snapshot"}');
    expect(await screen.findByText('This is not an fnx.tools settings file.')).toBeInTheDocument();
    expect(screen.queryByText('Restore these settings?')).not.toBeInTheDocument();
    expect(target.keys()).toEqual(['keep']);
    expect(reload).not.toHaveBeenCalled();
  });

  it('speaks Arabic', async () => {
    show(fresh(), () => {}, 'ar');
    expect(await screen.findByRole('button', { name: 'حفظ في ملف' })).toBeInTheDocument();
  });
});
