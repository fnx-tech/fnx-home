import { graphKinds, PricesGraphTabs } from './PricesGraph';
import { CoinChangeRow, DollarBlock, GoldBlock, PricesFooter, type PricesPartProps } from './PricesParts';

const UNIT_HIDDEN = '[@container(max-height:13rem)]:hidden';
const BADGE_HIDDEN = '[@container(max-width:15rem)]:hidden';
const LOWER_HIDDEN = '[@container(max-height:10rem)]:hidden';

/**
 * 6×4: the numbers at the start, one under another, and the 30-day graph (Dollar / Coins tabs) at the end at the content's full height. The dollar, the gold
 * with its karats, and the three coins each with its 24-hour change. A part the answer lacks is left out and the rest takes its room; with no history
 * there is no graph column.
 * A box too short for all of it (measured in the box) drops the units under the titles, then the 18 karat row, the third coin and the status line;
 * a narrow one drops the change badges.
 */
export function PricesWide({ view, history, t, language }: PricesPartProps) {
  const { dollar, coins, words } = view;
  const graph = graphKinds(view, history).length > 0;
  return (
    <div className="flex h-full [container-type:size] flex-col justify-between gap-1">
      <div className={graph ? 'grid min-h-0 flex-1 grid-cols-2 grid-rows-1 gap-x-3' : 'grid min-h-0 flex-1 grid-cols-1 grid-rows-1'}>
        <div className="flex min-h-0 min-w-0 flex-col justify-between gap-1">
          {dollar && <DollarBlock view={view} priceSize="2xl" unitClassName={UNIT_HIDDEN} badgeClassName={BADGE_HIDDEN} />}
          <GoldBlock view={view} unitClassName={UNIT_HIDDEN} badgeClassName={BADGE_HIDDEN} lastKaratClassName={LOWER_HIDDEN} />
          {coins.length > 0 && (
            <span className="flex min-w-0 flex-col">
              {coins.map((coin, index) => (
                <CoinChangeRow
                  key={coin.id}
                  coin={coin}
                  label={words.change}
                  className={index === 2 ? LOWER_HIDDEN : undefined}
                  badgeClassName={BADGE_HIDDEN}
                />
              ))}
            </span>
          )}
        </div>
        {graph && (
          <div className="min-h-0 min-w-0">
            <PricesGraphTabs view={view} history={history} t={t} language={language} />
          </div>
        )}
      </div>
      <div className={LOWER_HIDDEN}>
        <PricesFooter view={view} />
      </div>
    </div>
  );
}
