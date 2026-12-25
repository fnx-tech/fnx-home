import { formatTimeAgo } from '@fenix/ui';
import type { Language } from '../../platform/language/languages';
import type { PriceSource, Prices } from '../../platform/server/types';
import { amount, change, changeTone, coinPrice, postedDate } from './format';

const PREFIX = 'card.prices.';

export interface PriceChange {
  text: string;
  tone: 'success' | 'error' | 'neutral';
}

export interface PricesView {
  /** Each part that is absent from the answer is absent here, and a size leaves it out. `date` is set only for a price posted over 24 hours ago. */
  dollar: { value: string; change: PriceChange; date: string | undefined } | undefined;
  gold: { k21: string | undefined; k18: string | undefined; change: PriceChange | undefined; date: string | undefined } | undefined;
  /** `tip` is the coin's tooltip, "Name (SYMBOL)". */
  coins: { id: string; symbol: string; name: string; tip: string; price: string; change: PriceChange }[];
  /** Every source of the numbers on the card, each once (the dollar's, the gold's, the coins'). */
  sources: PriceSource[];
  status: { updated: string; failed: string | undefined };
  /** The tooltips of the dollar's and the gold's icons: the name and its unit. */
  tips: { dollar: string; gold: string };
  words: {
    dollar: string;
    per100: string;
    iqd: string;
    gold: string;
    perMithqal: string;
    k21: string;
    k18: string;
    coins: string;
    change: string;
    moreSources: string;
  };
}

interface PricesViewInput {
  prices: Prices;
  savedAt: number;
  now: number;
  hasFailed: boolean;
  language: Language;
  t: (key: string) => string;
}

const changeOf = (percent: number): PriceChange => ({ text: change(percent), tone: changeTone(percent) });

/** The words and formatted values every size of the card shows (UI-K3c); a size picks the parts it needs. */
export function pricesView({ prices, savedAt, now, hasFailed, language, t }: PricesViewInput): PricesView {
  const when = formatTimeAgo(savedAt, language, new Date(now));
  const { dollar, gold } = prices;
  const goldShown = gold && (gold.k21 !== undefined || gold.k18 !== undefined) ? gold : undefined;
  const sources = [
    ...(dollar?.sources ?? []),
    ...(goldShown?.sources ?? []),
    ...(prices.coins.length > 0 ? [prices.coinSource] : []),
  ].filter((source, index, all) => all.findIndex((other) => other.url === source.url) === index);
  return {
    dollar: dollar && {
      value: amount(dollar.iqdPer100),
      change: changeOf(dollar.change24h),
      date: postedDate(dollar.postedAt, now, language),
    },
    gold: goldShown && {
      k21: goldShown.k21 === undefined ? undefined : amount(goldShown.k21),
      k18: goldShown.k18 === undefined ? undefined : amount(goldShown.k18),
      change: goldShown.change24h === undefined ? undefined : changeOf(goldShown.change24h),
      date: postedDate(goldShown.postedAt, now, language),
    },
    coins: prices.coins.map((coin) => ({
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      tip: `${coin.name} (${coin.symbol})`,
      price: coinPrice(coin.usd),
      change: changeOf(coin.change24h),
    })),
    sources,
    status: { updated: t(`${PREFIX}updated`).replace('{when}', when), failed: hasFailed ? t(`${PREFIX}failed`) : undefined },
    tips: { dollar: `${t(`${PREFIX}dollar`)} · ${t(`${PREFIX}per100`)}`, gold: `${t(`${PREFIX}gold`)} · ${t(`${PREFIX}per-mithqal`)}` },
    words: {
      dollar: t(`${PREFIX}dollar`),
      per100: t(`${PREFIX}per100`),
      iqd: t(`${PREFIX}iqd`),
      gold: t(`${PREFIX}gold`),
      perMithqal: t(`${PREFIX}per-mithqal`),
      k21: t(`${PREFIX}k21`),
      k18: t(`${PREFIX}k18`),
      coins: t(`${PREFIX}coins`),
      change: t(`${PREFIX}change`),
      moreSources: t(`${PREFIX}sources-more`),
    },
  };
}
