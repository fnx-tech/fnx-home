import { useDeviceCapabilities } from '@fenix/ui';
import type { ComponentType } from 'react';
import { OwnFrame } from '../../platform/cards/OwnFrame';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import { directionOf } from '../../platform/language/languages';
import type { ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { visitorFixture } from '../../platform/server/fixtures/visitor';
import { useServerAnswer } from '../../platform/server/useServerAnswer';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { type BrowserFacts, readBrowserFacts } from '../../platform/visitor/browserFacts';
import { InternetLarge } from './InternetLarge';
import { InternetMiddle } from './InternetMiddle';
import type { InternetPartProps } from './InternetParts';
import { InternetSmall } from './InternetSmall';
import { internetView } from './internetView';
import { DATA_KEY, REFRESH_MS } from './stored';

/** Each offered size and the part that draws it (FT-C3); a size not listed falls back to the small one. */
const PARTS: Record<string, ComponentType<InternetPartProps>> = {
  '3x2': InternetSmall,
  '4x2': InternetMiddle,
  '4x6': InternetLarge,
};

interface InternetCardProps {
  box: CardBox;
  /** Where the address and place come from (FT-C4); the app passes its client, tests one on a fake fetch. */
  client: ServerClient;
  /** Defaults to the app's store; tests pass the one their client keeps answers in. */
  store?: DeviceStore;
  /** What this browser says about itself; defaults to reading it now, tests pass their own. */
  facts?: BrowserFacts;
}

/**
 * The container. The browser facts are worked out here, on the device, and show whatever the server does (plan C4); the
 * address and place come from our server and keep their last value when it is down.
 */
export function InternetCard({ box, client, store, facts }: InternetCardProps) {
  const { last, now, isLoading, hasFailed, refresh } = useServerAnswer({
    client,
    endpoint: ENDPOINTS.visitor,
    key: DATA_KEY,
    refreshMs: REFRESH_MS,
    store,
    preview: box.preview,
  });
  useCardCommand(box.id, 'refresh', refresh);
  const { screenWidth, screenHeight } = useDeviceCapabilities();
  const deviceFacts = facts ?? readBrowserFacts({ width: screenWidth, height: screenHeight });
  const Part = PARTS[box.size ?? '3x2'] ?? InternetSmall;

  // A preview with nothing saved shows the contract's fixture instead of the loading state; it never fetches.
  const shown = last ?? (box.preview ? { data: visitorFixture, savedAt: now } : undefined);
  const view = internetView({
    visitor: shown?.data,
    savedAt: shown?.savedAt,
    facts: deviceFacts,
    now,
    hasFailed,
    language: box.language,
    t: box.t,
  });

  return (
    <OwnFrame surface={box.surface} color={box.surfaceColor}>
      <div className="relative z-10 size-full">
        <Part view={view} isLoading={isLoading && !shown} preview={box.preview === true} direction={directionOf(box.language)} />
      </div>
    </OwnFrame>
  );
}
