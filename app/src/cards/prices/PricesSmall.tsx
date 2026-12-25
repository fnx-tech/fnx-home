import { Text } from '@fenix/ui';
import { useBoxSize } from '../../platform/cards/useBoxSize';
import { PriceIcon } from './PriceIcon';
import { ChangeBadge, CoinValue, goldKarats, LabelledValue, PricesFooter, type PricesPartProps, TitleWithUnit } from './PricesParts';

const SHORT_HIDDEN = '[@container(max-height:4.5rem)]:hidden';
const NARROW_HIDDEN = '[@container(max-width:7rem)]:hidden';

/** The price's text sizes, largest first, with their px; a digit or a comma takes about half an em, bold. */
const PRICE_SIZES = [
  { size: '3xl', px: 30 },
  { size: '2xl', px: 24 },
  { size: 'xl', px: 20 },
] as const;
const SMALLEST_PRICE = { size: 'xl', px: 20 } as const;
const PRICE_EM = 0.52;

/** The largest size at which `value` fits `width` px (the smallest when none does); `width` 0 (not measured, no layout) takes the largest. */
function priceSize(value: string, width: number): (typeof PRICE_SIZES)[number]['size'] {
  const fits = PRICE_SIZES.find((step) => width === 0 || value.length * PRICE_EM * step.px <= width);
  return (fits ?? SMALLEST_PRICE).size;
}

/**
 * 3×2: the dollar. Its name and 24-hour change, the price of 100 USD in dinars, then when it was updated and by whom.
 * With no dollar it shows the gold's karats, or the coins when that is all there is. It has no room for the day a price was posted.
 * A short box drops the status line, then the unit under the title; a narrow one drops the change and the currency word, and steps the price down a size until it fits.
 */
export function PricesSmall({ view }: PricesPartProps) {
  const { dollar, gold, coins, words, tips } = view;
  const box = useBoxSize();
  if (!dollar) {
    const karats = goldKarats(view);
    return (
      <div ref={box.ref} className="flex h-full [container-type:size] flex-col justify-between">
        <div className="flex min-w-0 items-center justify-between gap-2">
          {gold ? (
            <TitleWithUnit
              title={words.gold}
              unit={words.perMithqal}
              unitClassName={SHORT_HIDDEN}
              icon={<PriceIcon thing="gold" tip={tips.gold} />}
            />
          ) : (
            <Text size="xs" weight="medium" className="break-words">
              {words.coins}
            </Text>
          )}
          {gold?.change && <ChangeBadge value={gold.change} label={words.change} className={NARROW_HIDDEN} />}
        </div>
        <div className="flex flex-col">
          {gold
            ? karats.map((karat) => <LabelledValue key={karat.key} label={karat.label} value={karat.value} />)
            : coins.map((coin) => <CoinValue key={coin.id} coin={coin} />)}
        </div>
        <div className="[@container(max-height:5rem)]:hidden">
          <PricesFooter view={view} />
        </div>
      </div>
    );
  }
  return (
    <div ref={box.ref} className="flex h-full [container-type:size] flex-col justify-between">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <TitleWithUnit
          title={words.dollar}
          unit={words.per100}
          unitClassName={SHORT_HIDDEN}
          icon={<PriceIcon thing="dollar" tip={tips.dollar} />}
        />
        <ChangeBadge value={dollar.change} label={words.change} className={NARROW_HIDDEN} />
      </div>
      <div className="flex items-baseline gap-1">
        <Text size={priceSize(dollar.value, box.width)} weight="bold" numeric>
          {dollar.value}
        </Text>
        <Text size="xs" weight="semibold" className={NARROW_HIDDEN}>
          {words.iqd}
        </Text>
      </div>
      <div className="[@container(max-height:5rem)]:hidden">
        <PricesFooter view={view} />
      </div>
    </div>
  );
}
