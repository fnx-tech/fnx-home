import { Skeleton, Tabs, TabsList, TabsTrigger, Text } from '@fenix/ui';
import { CircleDollarSign, Coins } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { ChartKind } from './chartRows';
import { PriceIcon } from './PriceIcon';
import { graphKinds } from './PricesGraph';
import {
  ChangeBadge,
  CoinValue,
  goldKarats,
  LabelledValue,
  PostedDate,
  PricesFooter,
  type PricesPartProps,
  TitleWithUnit,
} from './PricesParts';

// The chart library is fetched only when this size is drawn (plan C5, FT-N2).
const PricesChart = lazy(() => import('./PricesChart'));

const SHORT_HIDDEN = '[@container(max-height:13rem)]:hidden';

/**
 * 4×4: the 4×2's numbers with the 30-day graph, a tab for the dollar and one for the coins (a lone graph has no tabs; with neither, none). The coins' change badges are
 * left out so the graph has room; the dollar's badge wraps under its value when the half column is too narrow.
 * A short box drops the graph and its tabs, then the units; a narrow one stacks the dollar over the gold and drops the change and the third coin.
 */
export function PricesLarge({ view, history, t, language }: PricesPartProps) {
  const { dollar, gold, coins, words, tips } = view;
  const karats = goldKarats(view);
  const kinds = graphKinds(view, history);
  const [chosen, setKind] = useState<ChartKind>('dollar');
  const kind = kinds.includes(chosen) ? chosen : kinds[0];
  const chart = kind && (
    <Suspense fallback={<Skeleton shape="block" className="size-full" aria-label={t('card.prices.chart.loading')} />}>
      <PricesChart
        kind={kind}
        history={history}
        coins={coins}
        label={`${kind === 'dollar' ? words.dollar : words.coins} · ${t('card.prices.chart.title')}`}
        language={language}
      />
    </Suspense>
  );
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-1">
      {(dollar || karats.length > 0) && (
        <div
          className={
            dollar && karats.length > 0 ? 'grid grid-cols-2 gap-x-3 [@container(max-width:12rem)]:grid-cols-1' : 'grid grid-cols-1'
          }
        >
          {dollar && (
            <span className="flex min-w-0 flex-col">
              <TitleWithUnit
                title={words.dollar}
                unit={words.per100}
                unitClassName={SHORT_HIDDEN}
                icon={<PriceIcon thing="dollar" tip={tips.dollar} />}
              />
              <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                <Text size="xl" weight="bold" numeric>
                  {dollar.value}
                </Text>
                <ChangeBadge value={dollar.change} label={words.change} className="[@container(max-width:12rem)]:hidden" />
                {dollar.date && <PostedDate date={dollar.date} />}
              </span>
            </span>
          )}
          {karats.length > 0 && (
            <span className="flex min-w-0 flex-col">
              <TitleWithUnit
                title={words.gold}
                unit={words.perMithqal}
                unitClassName={SHORT_HIDDEN}
                icon={<PriceIcon thing="gold" tip={tips.gold} />}
              />
              {karats.map((karat, index) => (
                <LabelledValue key={karat.key} label={karat.label} value={karat.value} date={index === 0 ? gold?.date : undefined} />
              ))}
            </span>
          )}
        </div>
      )}
      {coins.length > 0 && (
        <div className="grid grid-cols-3 gap-x-2 [@container(max-width:12rem)]:grid-cols-2">
          {coins.map((coin, index) => (
            <CoinValue key={coin.id} coin={coin} className={index === 2 ? '[@container(max-width:12rem)]:hidden' : undefined} />
          ))}
        </div>
      )}
      {kind && kinds.length > 1 && (
        <Tabs
          value={kind}
          onValueChange={(next) => setKind(next as ChartKind)}
          variant="pill"
          className="flex min-h-0 flex-1 flex-col gap-1 [@container(max-height:13rem)]:hidden"
        >
          <TabsList aria-label={t('card.prices.chart.title')}>
            <TabsTrigger value="dollar" icon={<CircleDollarSign aria-hidden />}>
              {words.dollar}
            </TabsTrigger>
            <TabsTrigger value="coins" icon={<Coins aria-hidden />}>
              {words.coins}
            </TabsTrigger>
          </TabsList>
          <div className="min-h-0 flex-1">{chart}</div>
        </Tabs>
      )}
      {kind && kinds.length === 1 && <div className="min-h-0 flex-1 [@container(max-height:13rem)]:hidden">{chart}</div>}
      <PricesFooter view={view} />
    </div>
  );
}
