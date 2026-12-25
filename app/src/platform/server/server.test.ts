import { describe, expect, it, vi } from 'vitest';
import { createDeviceStore } from '../store/createDeviceStore';
import { createMemoryBackend } from '../store/createMemoryBackend';
import { createServerClient } from './client';
import { serverAnswers, usesFixtures } from './config';
import { ENDPOINTS } from './endpoints';
import { pricesDollarOnlyFixture, pricesFixture, pricesGoldK21OnlyFixture, pricesRealFixture } from './fixtures/prices';
import { visitorFixtureV6 } from './fixtures/visitor';
import { isDay } from './shape';

const BASE = 'https://server.test/api';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A fetch that never answers but gives up when its signal aborts, as the real one does. */
const hanging: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });

function setup(fetcher: typeof fetch, options: { now?: () => number; timeoutMs?: number } = {}) {
  // the store and the client share one clock, so a test can age a kept answer
  const store = createDeviceStore(createMemoryBackend(), { now: options.now });
  const client = createServerClient({ base: BASE, fetcher, store, ...options });
  return { store, client };
}

describe('the server client', () => {
  it('reads a good answer', async () => {
    const { client } = setup(async () => json(pricesFixture));
    const result = await client.call(ENDPOINTS.prices);
    expect(result).toEqual({ ok: true, data: pricesFixture });
  });

  it('reads an answer of the wrong shape as an error', async () => {
    const { client } = setup(async () => json({ version: 1, dollar: 'high' }));
    expect(await client.call(ENDPOINTS.prices)).toEqual({ ok: false, failure: 'shape' });
  });

  it('reads an answer that is not JSON as an error', async () => {
    const { client } = setup(async () => new Response('<html>', { status: 200 }));
    expect(await client.call(ENDPOINTS.prices)).toEqual({ ok: false, failure: 'shape' });
  });

  it('reads an error status as an error', async () => {
    const { client } = setup(async () => json({}, 503));
    expect(await client.call(ENDPOINTS.prices)).toEqual({ ok: false, failure: 'status', status: 503 });
  });

  it('reads a lost connection as an error', async () => {
    const { client } = setup(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await client.call(ENDPOINTS.prices)).toEqual({ ok: false, failure: 'network' });
  });

  it('gives up on a timeout', async () => {
    const { client } = setup(hanging, { timeoutMs: 20 });
    expect(await client.call(ENDPOINTS.prices)).toEqual({ ok: false, failure: 'timeout' });
  });

  it('sends no cookies and no identifier', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => json(pricesFixture));
    const { client } = setup(fetcher);
    await client.call(ENDPOINTS.prices);
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/prices`);
    expect(init?.credentials).toBe('omit');
    expect(init?.referrerPolicy).toBe('no-referrer');
    expect(Object.keys(init?.headers ?? {}).map((name) => name.toLowerCase())).toEqual(['accept']);
  });

  it('sends the sign-in token only when a call is given one, and a body as JSON', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => json(ENDPOINTS.backupList.fixture({})));
    const { client } = setup(fetcher);
    await client.call(ENDPOINTS.backupList, { token: 'abc' });
    await client.call(ENDPOINTS.usage, { body: { version: 1 }, keepalive: true });
    const [, first] = fetcher.mock.calls[0] ?? [];
    const [, second] = fetcher.mock.calls[1] ?? [];
    expect(first?.headers).toMatchObject({ Authorization: 'Bearer abc' });
    expect(second?.headers).not.toHaveProperty('Authorization');
    expect(second?.headers).toMatchObject({ 'Content-Type': 'application/json' });
    expect(second?.body).toBe('{"version":1}');
    expect(second?.keepalive).toBe(true);
    expect(first?.keepalive).toBeUndefined();
  });

  it('fills path parts and the query', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => json(ENDPOINTS.backupDelete.fixture({})));
    const { client } = setup(fetcher);
    await client.call(ENDPOINTS.backupDelete, { params: { id: 'a b' }, token: 't' });
    expect(fetcher.mock.calls[0]?.[0]).toBe(`${BASE}/backup/snapshots/a%20b`);
    const pageInfo = vi.fn<typeof fetch>(async () => json(ENDPOINTS.pageInfo.fixture({ query: { url: 'https://example.com/' } })));
    await setup(pageInfo).client.call(ENDPOINTS.pageInfo, { query: { url: 'https://example.com/' } });
    expect(pageInfo.mock.calls[0]?.[0]).toBe(`${BASE}/page-info?url=https%3A%2F%2Fexample.com%2F`);
  });
});

describe('the kept answer', () => {
  const KEY = 'card.prices.data';

  it('is fetched, kept with its time, then reused while it is young', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => json(pricesFixture));
    let time = 1_000;
    const { client, store } = setup(fetcher, { now: () => time });
    const first = await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(first).toEqual({ data: pricesFixture, savedAt: 1_000, stale: false });
    expect(store.readEntry(KEY, { version: 1 })?.savedAt).toBe(1_000);

    time = 30_000;
    const second = await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(second.stale).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);

    time = 70_000;
    await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('keeps the last answer when a fetch times out', async () => {
    let time = 1_000;
    const { client, store } = setup(hanging, { now: () => time, timeoutMs: 20 });
    store.write(KEY, pricesFixture, 1);
    time = 10 * 60_000;
    const result = await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(result.failure).toBe('timeout');
    expect(result.stale).toBe(true);
    expect(result.data).toEqual(pricesFixture);
    expect(store.read(KEY, { version: 1 })).toEqual(pricesFixture);
  });

  it('keeps the last answer when the new one has the wrong shape', async () => {
    let time = 1_000;
    const { client, store } = setup(async () => json({ nonsense: true }), { now: () => time });
    store.write(KEY, pricesFixture, 1);
    time = 10 * 60_000;
    const result = await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(result).toMatchObject({ stale: true, failure: 'shape', data: pricesFixture });
  });

  it('gives no data and no stale mark when nothing was ever kept', async () => {
    const { client } = setup(async () => json({}, 500));
    expect(await client.getCached(KEY, ENDPOINTS.prices, 60_000)).toEqual({
      data: undefined,
      savedAt: undefined,
      stale: false,
      failure: 'status',
    });
  });

  it('ignores a kept value that is not an answer', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => json(pricesFixture));
    const { client, store } = setup(fetcher);
    store.write(KEY, { hand: 'edited' }, 1);
    const result = await client.getCached(KEY, ENDPOINTS.prices, 60_000);
    expect(result.data).toEqual(pricesFixture);
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

describe('the fixtures', () => {
  it('stand in while the base address is unset, and no request is made', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = createServerClient({ base: '', fetcher, store: createDeviceStore(createMemoryBackend()) });
    const result = await client.call(ENDPOINTS.prices);
    expect(result).toEqual({ ok: true, data: pricesFixture });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('never stand in for a missing server in a built site: every call fails as unavailable, and no request is made', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = createServerClient({ base: '', fixtures: false, fetcher, store: createDeviceStore(createMemoryBackend()) });
    const unavailable = { ok: false, failure: 'unavailable' };
    expect(await client.call(ENDPOINTS.prices)).toEqual(unavailable);
    expect(await client.call(ENDPOINTS.visitor)).toEqual(unavailable);
    expect(await client.call(ENDPOINTS.announcements)).toEqual(unavailable);
    expect(await client.call(ENDPOINTS.backupCode)).toEqual(unavailable);
    const cached = await client.getCached('card.prices.data', ENDPOINTS.prices);
    expect(cached).toMatchObject({ data: undefined, stale: false, failure: 'unavailable' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('are allowed only in development and tests, and only while the base address is unset', () => {
    expect(usesFixtures('', true)).toBe(true);
    expect(usesFixtures('', false)).toBe(false);
    expect(usesFixtures('https://fnx.tools/api', true)).toBe(false);
    expect(serverAnswers('', false)).toBe(false);
    expect(serverAnswers('', true)).toBe(true);
    expect(serverAnswers('https://fnx.tools/api', false)).toBe(true);
  });

  it('match the contract: every endpoint reads its own fixture', () => {
    for (const endpoint of Object.values(ENDPOINTS)) {
      const answer = endpoint.fixture({ query: { url: 'https://example.com/' } });
      expect(endpoint.isAnswer(answer), endpoint.id).toBe(true);
    }
  });

  it('include an IPv6 visitor and keep the graph to 30 days', () => {
    expect(ENDPOINTS.visitor.isAnswer(visitorFixtureV6)).toBe(true);
    expect(pricesFixture.history.dollar).toHaveLength(30);
    expect(pricesFixture.coins.length).toBeLessThanOrEqual(3);
  });

  it('are refused when a required field is missing', () => {
    expect(
      ENDPOINTS.announcements.isAnswer({ version: 1, items: [{ id: 'x', date: '2026-10-22', title: { ar: 'ع' }, body: { en: 'b' } }] }),
    ).toBe(false);
    expect(ENDPOINTS.visitor.isAnswer({ ...visitorFixtureV6, ipVersion: 5 })).toBe(false);
    expect(ENDPOINTS.pageInfo.isAnswer({ version: 1, url: 'javascript:alert(1)' })).toBe(false);
  });
});

describe('the prices check', () => {
  const ok = (answer: unknown) => ENDPOINTS.prices.isAnswer(answer);
  const raw = JSON.parse(JSON.stringify(pricesFixture));

  it('accepts an answer with parts missing', () => {
    for (const answer of [pricesDollarOnlyFixture, pricesGoldK21OnlyFixture, pricesRealFixture]) {
      expect(ok(JSON.parse(JSON.stringify(answer)))).toBe(true);
    }
    const { dollar: _d, ...noDollar } = raw;
    const { gold: _g, ...noGold } = raw;
    expect(ok(noDollar)).toBe(true);
    expect(ok(noGold)).toBe(true);
    const { k18: _k, change24h: _c, ...thinGold } = raw.gold;
    expect(ok({ ...raw, gold: thinGold })).toBe(true);
    expect(ok({ ...raw, gold: { ...thinGold, postedAt: '2026-12-17T13:11:53Z' } })).toBe(true);
  });

  it('refuses a present part with the wrong type, and an answer with nothing at all', () => {
    expect(ok({ ...raw, dollar: { ...raw.dollar, iqdPer100: '148500' } })).toBe(false);
    expect(ok({ ...raw, dollar: { ...raw.dollar, postedAt: 'yesterday' } })).toBe(false);
    expect(ok({ ...raw, dollar: { ...raw.dollar, postedAt: 5 } })).toBe(false);
    expect(ok({ ...raw, gold: { ...raw.gold, k21: 'x' } })).toBe(false);
    expect(ok({ ...raw, gold: { ...raw.gold, k18: null } })).toBe(false);
    expect(ok({ ...raw, gold: { ...raw.gold, change24h: '1' } })).toBe(false);
    expect(ok({ ...raw, gold: 'gold' })).toBe(false);
    const { dollar: _d, gold: _g, ...none } = raw;
    expect(ok({ ...none, coins: [] })).toBe(false);
  });
});

describe('a day in an answer', () => {
  it('is refused, not thrown on, when the calendar has no such day', () => {
    expect(isDay('2026-12-25')).toBe(true);
    for (const wrong of ['2026-13-45', '2026-02-30', '2026-1-1', '', null]) expect(isDay(wrong)).toBe(false);
  });
});
