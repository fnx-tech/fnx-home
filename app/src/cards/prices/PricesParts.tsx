import { Badge, Button, cn, Popover, PopoverContent, PopoverTrigger, Text } from '@fenix/ui';
import type { ReactNode } from 'react';
import type { PriceSource, Prices } from '../../platform/server/types';
import { hasOwnMark, PriceIcon } from './PriceIcon';
import type { PriceChange, PricesView } from './pricesView';

export interface PricesPartProps {
  view: PricesView;
  /** The 30 days of points; only the sizes with a graph draw them. */
  history: Prices['history'];
  /** The card's words, for the graph. */
  t: (key: string) => string;
  /** The page's language, for the graph's dates. */
  language: string;
}

/** The gold's karats that are present, each with its label and value; the 21 karat first. */
export function goldKarats(view: PricesView): { key: 'k21' | 'k18'; label: string; value: string }[] {
  const { gold, words } = view;
  const rows: { key: 'k21' | 'k18'; label: string; value: string }[] = [];
  if (gold?.k21 !== undefined) rows.push({ key: 'k21', label: words.k21, value: gold.k21 });
  if (gold?.k18 !== undefined) rows.push({ key: 'k18', label: words.k18, value: gold.k18 });
  return rows;
}

/** The change over 24 hours as a small badge; the sign is read in the page's direction, so it is kept left to right. */
export function ChangeBadge({ value, label, className }: { value: PriceChange; label: string; className?: string }) {
  return (
    <Badge tone={value.tone} size="xs" dir="ltr" aria-label={`${label}: ${value.text}`} className={cn('shrink-0', className)}>
      {value.text}
    </Badge>
  );
}

/** A title with its unit on a muted line under it, so neither is cut mid-word; the unit wraps rather than truncating. `unitClassName` lets a size drop the unit in a short box. `icon` leads the title. */
export function TitleWithUnit({
  title,
  unit,
  unitClassName,
  icon,
}: {
  title: string;
  unit: string;
  unitClassName?: string;
  icon?: ReactNode;
}) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex min-w-0 items-center gap-1">
        {icon}
        <Text size="xs" weight="medium" className="break-words">
          {title}
        </Text>
      </span>
      <Text size="2xs" tone="text-muted" className={cn('break-words', unitClassName)}>
        {unit}
      </Text>
    </span>
  );
}

function SourceLink({ source }: { source: PriceSource }) {
  return (
    <a href={source.url} target="_blank" rel="noopener noreferrer" className="min-w-0 underline-offset-4 hover:underline">
      <Text size="xs" tone="text-muted" className="block truncate">
        <bdi dir="ltr">{source.name}</bdi>
      </Text>
    </a>
  );
}

/**
 * The line under the prices: when they were updated (or that they could not be), then the first source as a link; any others sit behind a "+n" button.
 * `all` lists every source by name instead, wrapping onto more lines.
 */
export function PricesFooter({ view, all = false }: { view: PricesView; all?: boolean }) {
  const warning = view.status.failed;
  const status = (
    <Text size="xs" weight="normal" tone={warning ? 'warning' : 'text-muted'} role="status" className="shrink-0">
      {warning ?? view.status.updated}
    </Text>
  );
  if (all) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-3">
        {status}
        {view.sources.map((source) => (
          <SourceLink key={source.url} source={source} />
        ))}
      </div>
    );
  }
  const [first, ...rest] = view.sources;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {status}
      {first && <SourceLink source={first} />}
      {rest.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="xs" aria-label={view.words.moreSources.replace('{n}', String(rest.length))} className="shrink-0">
              <Text size="xs" tone="text-muted" numeric dir="ltr">
                +{rest.length}
              </Text>
            </Button>
          </PopoverTrigger>
          <PopoverContent>
            <ul className="flex flex-col gap-1">
              {rest.map((source) => (
                <li key={source.url}>
                  <SourceLink source={source} />
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

/** The day a price was posted, on a muted line like the units. */
export function PostedDate({ date, className }: { date: string; className?: string }) {
  return (
    <Text size="2xs" tone="text-muted" className={cn('shrink-0', className)}>
      {date}
    </Text>
  );
}

/** A label with its value at the other end: "21 karat    495,000". An `icon` leads the label, which a row named by its icon alone leaves out; a `date` follows the label, on its own line when the row lacks room. The label and the value are never cut. */
export function LabelledValue({
  label,
  value,
  date,
  icon,
  className,
}: {
  label?: string | undefined;
  icon?: ReactNode;
  value: string;
  date?: string | undefined;
  className?: string;
}) {
  return (
    <span className={cn('flex min-w-0 items-baseline justify-between gap-1', className)}>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
        {icon}
        {label && (
          <Text size="xs" weight="normal" className="break-words">
            {label}
          </Text>
        )}
        {date && <PostedDate date={date} />}
      </span>
      <Text size="xs" weight="semibold" numeric className="shrink-0">
        {value}
      </Text>
    </span>
  );
}

/** A coin's icon, its symbol (unless the icon names it) and its price as one unit, so the icon reads as belonging to that price. */
export function CoinValue({ coin, className }: { coin: PricesView['coins'][number]; className?: string }) {
  const known = hasOwnMark(coin.id);
  return (
    <span className={cn('flex min-w-0 items-baseline gap-1', className)}>
      <PriceIcon thing={{ coin: coin.id }} tip={coin.tip} named={known} />
      {!known && (
        <Text size="xs" weight="normal" className="truncate">
          {coin.symbol}
        </Text>
      )}
      <Text size="xs" weight="semibold" numeric className="shrink-0">
        {coin.price}
      </Text>
    </span>
  );
}

/** A coin's unit with its 24-hour change at the other end. */
export function CoinChangeRow({
  coin,
  label,
  className,
  badgeClassName,
}: {
  coin: PricesView['coins'][number];
  label: string;
  className?: string;
  badgeClassName?: string;
}) {
  return (
    <span className={cn('flex min-w-0 items-center justify-between gap-1', className)}>
      <CoinValue coin={coin} />
      <ChangeBadge value={coin.change} label={label} className={badgeClassName} />
    </span>
  );
}

/** A coin's icon, its name with the symbol muted after it, then its price and change at the end. The name is on show, so the icon is decorative. */
export function CoinNamedRow({
  coin,
  label,
  symbolClassName,
  badgeClassName,
}: {
  coin: PricesView['coins'][number];
  label: string;
  symbolClassName?: string;
  badgeClassName?: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PriceIcon thing={{ coin: coin.id }} tip={coin.tip} />
      <span className="flex min-w-0 items-baseline gap-1">
        <Text size="xs" weight="medium" className="truncate">
          {coin.name}
        </Text>
        <Text size="2xs" tone="text-muted" className={cn('shrink-0', symbolClassName)}>
          {coin.symbol}
        </Text>
      </span>
      <Text size="xs" weight="semibold" numeric className="ms-auto shrink-0">
        {coin.price}
      </Text>
      <ChangeBadge value={coin.change} label={label} className={badgeClassName} />
    </span>
  );
}

/** The dollar for the two widest sizes: its title and unit with the change at the end, the price large, the posted date beside it. */
export function DollarBlock({
  view,
  priceSize,
  unitClassName,
  badgeClassName,
}: {
  view: PricesView;
  priceSize: '2xl' | '3xl';
  unitClassName?: string;
  badgeClassName?: string;
}) {
  const { dollar, words, tips } = view;
  if (!dollar) return null;
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex min-w-0 items-start justify-between gap-2">
        <TitleWithUnit
          title={words.dollar}
          unit={words.per100}
          unitClassName={unitClassName}
          icon={<PriceIcon thing="dollar" tip={tips.dollar} />}
        />
        <ChangeBadge value={dollar.change} label={words.change} className={badgeClassName} />
      </span>
      <span className="flex min-w-0 items-baseline gap-2">
        <Text size={priceSize} weight="bold" numeric>
          {dollar.value}
        </Text>
        {dollar.date && <PostedDate date={dollar.date} />}
      </span>
    </span>
  );
}

/** The gold for the two widest sizes: its title and unit with its change at the end when present, then the karats; the posted date follows the first label. `lastKaratClassName` lets a size drop the 18 karat row. */
export function GoldBlock({
  view,
  unitClassName,
  badgeClassName,
  lastKaratClassName,
}: {
  view: PricesView;
  unitClassName?: string;
  badgeClassName?: string;
  lastKaratClassName?: string;
}) {
  const { gold, words, tips } = view;
  const karats = goldKarats(view);
  if (karats.length === 0) return null;
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex min-w-0 items-start justify-between gap-2">
        <TitleWithUnit
          title={words.gold}
          unit={words.perMithqal}
          unitClassName={unitClassName}
          icon={<PriceIcon thing="gold" tip={tips.gold} />}
        />
        {gold?.change && <ChangeBadge value={gold.change} label={words.change} className={badgeClassName} />}
      </span>
      {karats.map((karat, index) => (
        <LabelledValue
          key={karat.key}
          label={karat.label}
          value={karat.value}
          date={index === 0 ? gold?.date : undefined}
          className={index === 0 ? undefined : lastKaratClassName}
        />
      ))}
    </span>
  );
}
