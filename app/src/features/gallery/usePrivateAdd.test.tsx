import { Blob as NodeBlob } from 'node:buffer';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePrivateAdd } from './usePrivateAdd';

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const info = {
  id: 'my-widget',
  name: { en: 'My widget', ar: 'أداتي' },
  author: 'Me',
  sizes: [{ w: 2, h: 2 }],
  outside: [],
  storage: 'none',
  version: '1.0.0',
  entry: 'dist/widget.js',
  words: { en: {}, ar: {} },
};
const FILE = `/*! fnx-widget ${JSON.stringify(info)} */\nconsole.log(1);`;

/** A download the test finishes by hand, so a cancel can come while the read is busy. */
function slowLink() {
  let finish: () => void = () => undefined;
  let signal: AbortSignal | undefined | null;
  const fetcher = vi.fn(
    (_address: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve) => {
        signal = init?.signal;
        finish = () => resolve(new Response(FILE));
      }),
  ) as unknown as typeof fetch;
  const kept = new Map<string, Blob>();
  const files = {
    put: async (blob: Blob) => {
      kept.set('f1', blob);
      return 'f1';
    },
    get: async (id: string) => kept.get(id),
    remove: async (id: string) => void kept.delete(id),
  };
  return { fetcher, files, kept, finish: () => finish(), signal: () => signal };
}

describe('cancelling a private add', () => {
  it('cancelling while the read is busy deletes the file it kept and leaves no review behind', async () => {
    const link = slowLink();
    const { result } = renderHook(() => usePrivateAdd({ deps: { fetcher: link.fetcher, files: link.files }, onConfirm: vi.fn() }));
    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = result.current.readLink('https://example.com/w.js');
    });
    await waitFor(() => expect(result.current.phase.step).toBe('busy'));

    await act(async () => {
      await result.current.discard();
    });
    expect(link.signal()?.aborted).toBe(true);
    link.finish();
    await act(async () => {
      await reading;
    });
    expect(link.kept.size).toBe(0);
    expect(result.current.phase.step).toBe('pick');
    expect(result.current.problem).toBeUndefined();
  });

  it('a read that finishes without a cancel still reaches the review', async () => {
    const link = slowLink();
    const { result } = renderHook(() => usePrivateAdd({ deps: { fetcher: link.fetcher, files: link.files }, onConfirm: vi.fn() }));
    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = result.current.readLink('https://example.com/w.js');
    });
    await waitFor(() => expect(link.signal()).toBeDefined());
    link.finish();
    await act(async () => {
      await reading;
    });
    expect(result.current.phase.step).toBe('review');
    expect(link.kept.size).toBe(1);
  });
});
