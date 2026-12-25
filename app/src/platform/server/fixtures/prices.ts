import type { PricePoint, Prices } from '../types';

const DAY = 86_400_000;
/** A fixed time, so a test and a screenshot show the same thing every run. */
const END = Date.parse('2026-10-22T08:00:00Z');

/** 30 daily points ending at `END`, drifting around `base` by a fixed wave. */
function series(base: number, swing: number): PricePoint[] {
  return Array.from({ length: 30 }, (_, i) => ({ t: END - (29 - i) * DAY, v: Math.round(base + Math.sin(i / 3) * swing) }));
}

export const pricesFixture: Prices = {
  version: 1,
  updatedAt: '2026-10-22T08:00:00Z',
  dollar: {
    iqdPer100: 148_500,
    change24h: 0.3,
    sources: [
      { name: 'Example channel A', url: 'https://t.me/example_a' },
      { name: 'Example channel B', url: 'https://t.me/example_b' },
    ],
  },
  gold: {
    k21: 495_000,
    k18: 424_000,
    change24h: -0.4,
    sources: [{ name: 'Example channel A', url: 'https://t.me/example_a' }],
  },
  coins: [
    { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', usd: 98_000, change24h: 1.2 },
    { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', usd: 3_900, change24h: -0.8 },
    { id: 'binancecoin', symbol: 'BNB', name: 'BNB', usd: 640, change24h: 0.1 },
  ],
  history: {
    dollar: series(148_000, 600),
    coins: {
      bitcoin: series(96_000, 3_000),
      ethereum: series(3_800, 150),
      binancecoin: series(630, 20),
    },
  },
  coinSource: { name: 'CoinGecko', url: 'https://www.coingecko.com' },
};

/** The dollar alone: no gold, no coins. */
export const pricesDollarOnlyFixture: Prices = {
  ...pricesFixture,
  gold: undefined,
  coins: [],
  history: { dollar: pricesFixture.history.dollar, coins: {} },
};

/** Gold 21 karat alone, posted days before the server published. */
export const pricesGoldK21OnlyFixture: Prices = {
  ...pricesFixture,
  dollar: undefined,
  gold: { k21: 885_000, sources: [{ name: 'Example channel A', url: 'https://t.me/example_a' }], postedAt: '2026-10-17T13:11:53Z' },
  coins: [],
  history: { dollar: [], coins: {} },
};

/** An answer the server really published: the dollar and gold 21 karat, no 18 karat, no coins. */
export const pricesRealFixture: Prices = {
  version: 1,
  updatedAt: '2026-12-21T09:00:00Z',
  dollar: {
    iqdPer100: 168_450,
    change24h: 0,
    sources: [{ name: 'Example channel A', url: 'https://t.me/example_a' }],
    postedAt: '2026-12-20T17:53:50Z',
  },
  gold: {
    k21: 885_000,
    sources: [{ name: 'Example channel B', url: 'https://t.me/example_b' }],
    postedAt: '2026-12-17T13:11:53Z',
  },
  coins: [],
  history: { dollar: [], coins: {} },
  coinSource: { name: 'CoinGecko', url: 'https://www.coingecko.com' },
};
