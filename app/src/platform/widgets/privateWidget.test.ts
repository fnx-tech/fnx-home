import { Blob as NodeBlob } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOWNLOAD_LIMIT_BYTES } from './fileKeeper';
import { addPrivateFromFile, addPrivateFromLink, PRIVATE_LIMIT_BYTES, readEmbeddedInfo, readEmbeddedWidget } from './privateWidget';

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
});

const info = {
  id: 'my-widget',
  name: { en: 'My widget', ar: 'أداتي' },
  author: 'Me',
  sizes: [{ w: 2, h: 2 }],
  outside: [{ address: 'https://api.example.com', reason: { en: 'Reads data', ar: 'يقرأ بيانات' }, when: 'On open' }],
  storage: 'none',
  version: '1.0.0',
  entry: 'dist/widget.js',
};
const bothWords = { en: { title: 'Hi' }, ar: { title: 'مرحبا' } };
const withInfo = (code = 'console.log(1);') => `/*! fnx-widget ${JSON.stringify({ ...info, words: bothWords })} */\n${code}`;
const fileOf = (text: string | Uint8Array<ArrayBuffer>) => new NodeBlob([text]) as unknown as Blob;
const memory = () => {
  const put = vi.fn(async (_blob: Blob) => 'file-1');
  return put;
};

describe('adding a private widget', () => {
  it('keeps an added file and its info', async () => {
    const put = memory();
    const result = await addPrivateFromFile(fileOf(withInfo()), { put });
    expect(result).toMatchObject({ ok: true, fileId: 'file-1', source: 'file' });
    expect(result.ok && result.info.outside[0]?.address).toBe('https://api.example.com');
    expect(put).toHaveBeenCalledTimes(1);

    const link = await addPrivateFromLink('https://example.com/w.js', { put, fetcher: async () => new Response(withInfo()) });
    expect(link).toMatchObject({ ok: true, source: 'link' });
  });

  it('refuses a file over the limit, a file with no info, a link that is not https', async () => {
    const put = memory();
    const header = `/*! fnx-widget ${JSON.stringify({ ...info, words: bothWords })} */\n`;
    const big = new Uint8Array(PRIVATE_LIMIT_BYTES + 1024);
    big.set(new TextEncoder().encode(header));
    big.set(randomBytes(PRIVATE_LIMIT_BYTES), header.length);
    expect(await addPrivateFromFile(fileOf(big), { put })).toEqual({ ok: false, reason: 'tooLarge' });
    expect(await addPrivateFromFile(fileOf('console.log(1);'), { put })).toEqual({ ok: false, reason: 'noInfo' });
    expect(await addPrivateFromFile(fileOf('/*! fnx-widget {"id":"x"} */\ncode'), { put })).toEqual({ ok: false, reason: 'noInfo' });
    const fetcher = vi.fn();
    expect(await addPrivateFromLink('http://example.com/w.js', { put, fetcher })).toEqual({ ok: false, reason: 'notHttps' });
    expect(await addPrivateFromLink('not a link', { put, fetcher })).toEqual({ ok: false, reason: 'notHttps' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('a link whose body keeps coming past the download limit ends as too large and keeps nothing', async () => {
    const put = memory();
    const huge = new Uint8Array(DOWNLOAD_LIMIT_BYTES + 1);
    const result = await addPrivateFromLink('https://example.com/w.js', { put, fetcher: async () => new Response(huge) });
    expect(result).toEqual({ ok: false, reason: 'tooLarge' });
    expect(put).not.toHaveBeenCalled();
  });

  it("a link that does not allow reading ends as 'use Add from file'", async () => {
    const put = memory();
    const result = await addPrivateFromLink('https://example.com/w.js', {
      put,
      online: () => true,
      fetcher: (async (_address: string, init: RequestInit) => {
        if (init.mode === 'no-cors') return new Response(null);
        throw new TypeError('Failed to fetch');
      }) as typeof fetch,
    });
    expect(result).toEqual({ ok: false, reason: 'blocked' });
    expect(put).not.toHaveBeenCalled();
  });

  it('storage full ends with its own message and keeps nothing', async () => {
    const put = vi.fn(async () => Promise.reject(new Error('QuotaExceededError')));
    expect(await addPrivateFromFile(fileOf(withInfo()), { put })).toEqual({ ok: false, reason: 'storage' });
  });

  it('reads the info only from the first line', () => {
    expect(readEmbeddedInfo(withInfo())?.id).toBe('my-widget');
    expect(readEmbeddedInfo(`code();\n/*! fnx-widget ${JSON.stringify({ ...info, words: bothWords })} */\n`)).toBeNull();
  });

  it('reads both words files from the first line', () => {
    const words = { en: { title: 'Hi', nested: { a: 'A' } }, ar: { title: 'مرحبا' } };
    const source = `/*! fnx-widget ${JSON.stringify({ ...info, words })} */\ncode`;
    expect(readEmbeddedWidget(source)?.words).toEqual(words);
  });

  it('refuses a first line whose words are missing, or lack an object for either language', async () => {
    const line = (words: unknown) => `/*! fnx-widget ${JSON.stringify({ ...info, words })} */\ncode`;
    expect(readEmbeddedWidget(`/*! fnx-widget ${JSON.stringify(info)} */\ncode`)).toBeNull();
    expect(readEmbeddedWidget(line({ en: { title: 'Hi' } }))).toBeNull();
    expect(readEmbeddedWidget(line({ en: 'x', ar: {} }))).toBeNull();
    expect(readEmbeddedWidget(line({ en: {}, ar: [] }))).toBeNull();
    expect(await addPrivateFromFile(fileOf(`/*! fnx-widget ${JSON.stringify(info)} */\ncode`), { put: memory() })).toEqual({
      ok: false,
      reason: 'noInfo',
    });
  });

  it('keeps the words with the added widget', async () => {
    const words = { en: { title: 'Hi' }, ar: { title: 'مرحبا' } };
    const result = await addPrivateFromFile(fileOf(`/*! fnx-widget ${JSON.stringify({ ...info, words })} */\ncode`), { put: memory() });
    expect(result.ok && result.words).toEqual(words);
  });

  it('limits the compressed size to 500,000 bytes', () => {
    expect(PRIVATE_LIMIT_BYTES).toBe(500_000);
  });
});
