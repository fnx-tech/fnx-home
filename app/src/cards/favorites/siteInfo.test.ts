import { describe, expect, it, vi } from 'vitest';
import { createServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { fetchPageInfo } from './siteInfo';

const BASE = 'https://example.test/api';

function clientWith(fetcher: typeof fetch) {
  return createServerClient({ base: BASE, fetcher, timeoutMs: 1000 });
}

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('fetchPageInfo', () => {
  it('gives the page title as the name and the icon link, sending only the typed address', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      answer({ version: 1, url: 'https://shop.example.com/', title: 'The Shop', icon: 'https://shop.example.com/i.png' }),
    );
    const info = await fetchPageInfo('https://shop.example.com/', { client: clientWith(fetcher), configured: true });
    expect(info).toEqual({ name: 'The Shop', icon: 'https://shop.example.com/i.png' });
    expect(fetcher.mock.calls[0]?.[0]).toBe(`${BASE}${ENDPOINTS.pageInfo.path}?url=https%3A%2F%2Fshop.example.com%2F`);
  });

  it('leaves out a title or icon the page does not give', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => answer({ version: 1, url: 'https://a.example.com/' }));
    expect(await fetchPageInfo('https://a.example.com/', { client: clientWith(fetcher), configured: true })).toEqual({});
  });

  it('gives null when the call fails, so the domain and /favicon.ico stay', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => answer({ error: 'unreachable' }, 404));
    expect(await fetchPageInfo('https://a.example.com/', { client: clientWith(fetcher), configured: true })).toBeNull();
  });

  it('gives null and makes no request while no server address is set', async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect(await fetchPageInfo('https://a.example.com/', { client: clientWith(fetcher), configured: false })).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
