import { Text } from '@fenix/ui';
import { PriceIcon } from './PriceIcon';
import { ChangeBadge, CoinValue, goldKarats, LabelledValue, PostedDate, PricesFooter, type PricesPartProps } from './PricesParts';

/**
 * 4×2: the dollar with its change, the gold karats, the three coins in a row, then the status and sources. A part the answer lacks is left out.
 * A box too small for all of it (measured in the box) drops the coins, then the status line; a narrow one drops the dollar's name, then its change.
 * The karats wrap onto a second line rather than cut a label.
 */
export function PricesMiddle({ view }: PricesPartProps) {
  const { dollar, gold, coins, words, tips } = view;
  const karats = goldKarats(view);
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between">
      {dollar && (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="flex min-w-0 items-baseline gap-1">
            <PriceIcon thing="dollar" tip={tips.dollar} named />
            <Text size="xl" weight="bold" numeric>
              {dollar.value}
            </Text>
            <Text size="xs" weight="semibold" className="break-words [@container(max-width:14rem)]:hidden">
              {words.iqd} · {words.dollar}
            </Text>
            {dollar.date && <PostedDate date={dollar.date} className="[@container(max-width:14rem)]:hidden" />}
          </span>
          <ChangeBadge value={dollar.change} label={words.change} className="[@container(max-width:9rem)]:hidden" />
        </div>
      )}
      {karats.length > 0 && (
        <div className={karats.length > 1 ? 'flex flex-wrap justify-between gap-x-3' : 'grid grid-cols-1'}>
          {karats.map((karat, index) => (
            <LabelledValue
              key={karat.key}
              label={index === 0 ? `${words.gold} ${karat.label}` : karat.label}
              value={karat.value}
              date={index === 0 ? gold?.date : undefined}
              icon={index === 0 ? <PriceIcon thing="gold" tip={tips.gold} /> : undefined}
              className={index === 0 ? undefined : '[@container(max-height:4.5rem)]:hidden'}
            />
          ))}
        </div>
      )}
      {coins.length > 0 && (
        <div className="grid grid-cols-3 gap-x-2 [@container(max-width:12rem)]:grid-cols-2 [@container(max-height:5rem)]:hidden">
          {coins.map((coin, index) => (
            <CoinValue key={coin.id} coin={coin} className={index === 2 ? '[@container(max-width:12rem)]:hidden' : undefined} />
          ))}
        </div>
      )}
      <div className="[@container(max-height:4rem)]:hidden">
        <PricesFooter view={view} />
      </div>
    </div>
  );
}
