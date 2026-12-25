import { Skeleton, Tabs, TabsList, TabsTrigger, Text } from '@fenix/ui';
import { CircleDollarSign, Coins } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { Prices } from '../../platform/server/types';
import type { ChartKind } from './chartRows';
import type { PricesView } from './pricesView';

// The chart library is fetched only when a size that draws a graph is shown (plan C5, FT-N2).
const PricesChart = lazy(() => import('./PricesChart'));

interface GraphProps {
  view: PricesView;
  history: Prices['history'];
  t: (key: string) => string;
  language: string;
}

/** The graphs there are points for: the dollar when it is shown and has history, the coins when any coin has. */
export function graphKinds(view: PricesView, history: Prices['history']): ChartKind[] {
  const dollar = view.dollar && history.dollar.length > 0;
  const coins = view.coins.some((coin) => (history.coins[coin.id]?.length ?? 0) > 0);
  return [...(dollar ? (['dollar'] as const) : []), ...(coins ? (['coins'] as const) : [])];
}

function Graph({ kind, view, history, t, language }: GraphProps & { kind: ChartKind }) {
  const word = kind === 'dollar' ? view.words.dollar : view.words.coins;
  return (
    <Suspense fallback={<Skeleton shape="block" className="size-full" aria-label={t('card.prices.chart.loading')} />}>
      <PricesChart
        kind={kind}
        history={history}
        coins={view.coins}
        label={`${word} · ${t('card.prices.chart.title')}`}
        language={language}
      />
    </Suspense>
  );
}

/** One graph filling its box, under a Dollar / Coins `Tabs` when there are two (a lone graph has no tabs). */
export function PricesGraphTabs({ view, history, t, language }: GraphProps) {
  const kinds = graphKinds(view, history);
  const [chosen, setKind] = useState<ChartKind>('dollar');
  const kind = kinds.includes(chosen) ? chosen : kinds[0];
  if (!kind) return null;
  const graph = <Graph kind={kind} view={view} history={history} t={t} language={language} />;
  if (kinds.length === 1) return <div className="size-full">{graph}</div>;
  return (
    <Tabs value={kind} onValueChange={(next) => setKind(next as ChartKind)} variant="pill" className="flex size-full flex-col gap-1">
      <TabsList aria-label={t('card.prices.chart.title')}>
        <TabsTrigger value="dollar" icon={<CircleDollarSign aria-hidden />}>
          {view.words.dollar}
        </TabsTrigger>
        <TabsTrigger value="coins" icon={<Coins aria-hidden />}>
          {view.words.coins}
        </TabsTrigger>
      </TabsList>
      <div className="min-h-0 flex-1">{graph}</div>
    </Tabs>
  );
}

/** Every graph at once, each under its small title with its icon, the dollar above the coins; no tabs. */
export function PricesGraphPair({ view, history, t, language }: GraphProps) {
  return (
    <div className="flex size-full min-h-0 flex-col gap-2">
      {graphKinds(view, history).map((kind) => (
        <div key={kind} className="flex min-h-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1">
            {kind === 'dollar' ? (
              <CircleDollarSign aria-hidden className="size-4 shrink-0" />
            ) : (
              <Coins aria-hidden className="size-4 shrink-0" />
            )}
            <Text size="xs" weight="medium">
              {kind === 'dollar' ? view.words.dollar : view.words.coins}
            </Text>
          </span>
          <div className="min-h-0 flex-1">
            <Graph kind={kind} view={view} history={history} t={t} language={language} />
          </div>
        </div>
      ))}
    </div>
  );
}
