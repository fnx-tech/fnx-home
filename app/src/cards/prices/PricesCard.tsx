import { Skeleton, Text } from '@fenix/ui';
import type { ComponentType, ReactNode } from 'react';
import { OwnFrame } from '../../platform/cards/OwnFrame';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import type { ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { pricesFixture } from '../../platform/server/fixtures/prices';
import { useServerAnswer } from '../../platform/server/useServerAnswer';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { PricesGrand } from './PricesGrand';
import { PricesLarge } from './PricesLarge';
import { PricesMiddle } from './PricesMiddle';
import type { PricesPartProps } from './PricesParts';
import { PricesSmall } from './PricesSmall';
import { PricesWide } from './PricesWide';
import { pricesView } from './pricesView';
import { DATA_KEY, REFRESH_MS } from './stored';

const PREFIX = 'card.prices.';

/** Each offered size and the part that draws it (FT-C3); a size not listed falls back to the small one. */
const PARTS: Record<string, ComponentType<PricesPartProps>> = {
  '3x2': PricesSmall,
  '4x2': PricesMiddle,
  '4x4': PricesLarge,
  '6x4': PricesWide,
  '8x6': PricesGrand,
};

interface PricesCardProps {
  box: CardBox;
  /** Where the prices come from (FT-C4); the app passes its client, tests one on a fake fetch. */
  client: ServerClient;
  /** Defaults to the app's store; tests pass the one their client keeps answers in. */
  store?: DeviceStore;
}

/** The container: owns the data, the loading and failed states, and picks the part for the size. */
export function PricesCard({ box, client, store }: PricesCardProps) {
  const { last, now, hasFailed, refresh } = useServerAnswer({
    client,
    endpoint: ENDPOINTS.prices,
    key: DATA_KEY,
    refreshMs: REFRESH_MS,
    store,
    preview: box.preview,
  });
  useCardCommand(box.id, 'refresh', refresh);
  const Part = PARTS[box.size ?? '3x2'] ?? PricesSmall;

  // A preview with nothing saved shows the contract's fixture instead of the loading state; it never fetches.
  const answer = last ?? (box.preview ? { data: pricesFixture, savedAt: now } : undefined);
  // An answer with nothing to draw takes the same road as no answer.
  const shown = answer && (answer.data.dollar || answer.data.gold || answer.data.coins.length > 0) ? answer : undefined;

  let body: ReactNode;
  if (shown) {
    const view = pricesView({ prices: shown.data, savedAt: shown.savedAt, now, hasFailed, language: box.language, t: box.t });
    body = <Part view={view} history={shown.data.history} t={box.t} language={box.language} />;
  } else if (hasFailed) {
    body = (
      <div className="flex h-full items-center">
        <Text size="sm" role="status">
          {box.t(`${PREFIX}unavailable`)}
        </Text>
      </div>
    );
  } else {
    body = (
      <div className="flex h-full flex-col justify-between" role="status" aria-busy="true" aria-label={box.t(`${PREFIX}loading`)}>
        <Skeleton shape="line" className="h-4 w-24" />
        <Skeleton shape="line" className="h-8 w-20" />
        <Skeleton shape="line" className="h-3 w-16" />
      </div>
    );
  }

  return (
    <OwnFrame surface={box.surface} color={box.surfaceColor}>
      <div className="relative z-10 size-full">{body}</div>
    </OwnFrame>
  );
}
