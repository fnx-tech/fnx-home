import { cn, Tooltip, TooltipContent, TooltipTrigger } from '@fenix/ui';
import { Bitcoin, CircleDollarSign, Coins } from 'lucide-react';
import type { ComponentType } from 'react';

type Mark = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/** The Ethereum diamond: lucide has none; drawn in its 24 grid with its 2 stroke. */
function EthereumMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn('stroke-current', className)}
    >
      <path d="M12 2 5.5 12 12 15.5 18.5 12Z" />
      <path d="M5.5 15.5 12 22l6.5-6.5L12 19Z" />
    </svg>
  );
}

/** A single gold coin: an outer rim, a faint fill, an inner ring and a bar. */
function GoldCoinMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn('stroke-current text-status-warning', className)}
    >
      <circle cx="12" cy="12" r="10" className="fill-current" fillOpacity={0.2} />
      <circle cx="12" cy="12" r="6" />
      <path d="M12 9.5v5" />
    </svg>
  );
}

/** What a coin's mark is, by the server's `id`; a coin not listed has no mark of its own and shows `Coins` beside its symbol. */
const COIN_MARKS: Record<string, Mark> = { bitcoin: Bitcoin, ethereum: EthereumMark };

/** True when the coin's mark alone names it, so its symbol text is left out. */
export const hasOwnMark = (coinId: string) => Object.hasOwn(COIN_MARKS, coinId);

export type PriceThing = 'dollar' | 'gold' | { coin: string };

function markOf(thing: PriceThing): Mark {
  if (thing === 'dollar') return CircleDollarSign;
  if (thing === 'gold') return GoldCoinMark;
  return COIN_MARKS[thing.coin] ?? Coins;
}

/**
 * The icon of a priced thing with a tooltip of `tip` on hover. `named` adds `tip` as a hidden name for screen readers (an icon that replaces text);
 * without it the icon is decorative, beside text that says the same, and only the hover tooltip remains.
 */
export function PriceIcon({ thing, tip, named = false }: { thing: PriceThing; tip: string; named?: boolean }) {
  const MarkIcon = markOf(thing);
  const icon = <MarkIcon aria-hidden className="size-4 shrink-0" />;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {named ? (
          <span className="inline-flex shrink-0 items-center self-center">
            <span className="sr-only">{tip}</span>
            {icon}
          </span>
        ) : (
          <span aria-hidden="true" className="inline-flex shrink-0 self-center">
            {icon}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}
