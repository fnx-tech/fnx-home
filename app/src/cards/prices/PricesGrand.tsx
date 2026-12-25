import { graphKinds, PricesGraphPair } from './PricesGraph';
import { CoinNamedRow, DollarBlock, GoldBlock, PricesFooter, type PricesPartProps } from './PricesParts';

const UNIT_HIDDEN = '[@container(max-height:20rem)]:hidden';
const BADGE_HIDDEN = '[@container(max-width:20rem)]:hidden';
const SYMBOL_HIDDEN = '[@container(max-width:30rem)]:hidden';
const LOWER_HIDDEN = '[@container(max-height:15rem)]:hidden';

/**
 * 8×6: the 6×4's numbers with the dollar's price larger and the coins as a list with their names, and both 30-day graphs at once at the end, the dollar above the coins,
 * each under its small title. Every source is listed by name under them. A part the answer lacks is left out and the rest takes its room; with no history there is no graph column.
 * A box too short for all of it (measured in the box) drops the units under the titles, then the 18 karat row; a narrow one drops the coins' symbols, then the change badges.
 */
export function PricesGrand({ view, history, t, language }: PricesPartProps) {
  const { dollar, coins, words } = view;
  const graph = graphKinds(view, history).length > 0;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-2">
      <div className={graph ? 'grid min-h-0 flex-1 grid-cols-2 grid-rows-1 gap-x-4' : 'grid min-h-0 flex-1 grid-cols-1 grid-rows-1'}>
        <div className="flex min-h-0 min-w-0 flex-col justify-between gap-1">
          {dollar && <DollarBlock view={view} priceSize="3xl" unitClassName={UNIT_HIDDEN} badgeClassName={BADGE_HIDDEN} />}
          <GoldBlock view={view} unitClassName={UNIT_HIDDEN} badgeClassName={BADGE_HIDDEN} lastKaratClassName={LOWER_HIDDEN} />
          {coins.length > 0 && (
            <span className="flex min-w-0 flex-col gap-1">
              {coins.map((coin) => (
                <CoinNamedRow
                  key={coin.id}
                  coin={coin}
                  label={words.change}
                  symbolClassName={SYMBOL_HIDDEN}
                  badgeClassName={BADGE_HIDDEN}
                />
              ))}
            </span>
          )}
        </div>
        {graph && (
          <div className="min-h-0 min-w-0">
            <PricesGraphPair view={view} history={history} t={t} language={language} />
          </div>
        )}
      </div>
      <PricesFooter view={view} all />
    </div>
  );
}
