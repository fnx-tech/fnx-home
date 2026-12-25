import { type ChartConfig, ChartContainer, ChartLine, ChartTooltip, ChartTooltipContent } from '@fenix/ui/chart';
import { LineChart, XAxis, YAxis } from 'recharts';
import type { Prices } from '../../platform/server/types';
import { type ChartKind, rowsOf } from './chartRows';
import { amount } from './format';

interface PricesChartProps {
  kind: ChartKind;
  history: Prices['history'];
  /** The coins of the card, in order, for the names of the lines. */
  coins: readonly { id: string; symbol: string }[];
  /** The graph's name, read aloud. */
  label: string;
  language: string;
}

const SERIES_TONES = ['emerald', 'orange', 'pink', 'rose', 'teal'] as const;

/**
 * The 30-day graph of the large size: one line for the dollar, or the three coins' change since the first day. It lives in
 * its own file so the chart library is fetched only when the large size is drawn (plan C5).
 */
export default function PricesChart({ kind, history, coins, label, language }: PricesChartProps) {
  const keys = kind === 'dollar' ? ['dollar'] : coins.map((coin) => coin.id);
  const config: ChartConfig = Object.fromEntries(
    keys.map((key, index) => [
      key,
      {
        label: kind === 'dollar' ? label : (coins.find((coin) => coin.id === key)?.symbol ?? key),
        tone: SERIES_TONES[index % SERIES_TONES.length] ?? 'emerald',
      },
    ]),
  );
  const dayFormat = new Intl.DateTimeFormat(`${language}-u-nu-latn`, { day: 'numeric', month: 'short' });
  return (
    <ChartContainer config={config} box="none" className="size-full min-h-0 aspect-auto" role="img" aria-label={label}>
      <LineChart data={rowsOf(kind, history, coins)} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
        <XAxis dataKey="t" hide />
        <YAxis hide domain={['auto', 'auto']} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              locale="en-US"
              labelFormatter={(_, payload) => dayFormat.format(new Date(Number(payload?.[0]?.payload?.t ?? 0)))}
              formatter={(value, name) =>
                `${config[String(name)]?.label ?? name}: ${kind === 'dollar' ? amount(Number(value)) : `${value}%`}`
              }
            />
          }
        />
        {keys.map((key) => (
          <ChartLine
            key={key}
            dataKey={key}
            type="monotone"
            dot={false}
            connectNulls
            stroke={`var(--color-${key})`}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
