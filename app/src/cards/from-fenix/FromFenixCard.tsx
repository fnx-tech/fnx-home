import { Skeleton, Text } from '@fenix/ui';
import type { ComponentType } from 'react';
import { OwnFrame } from '../../platform/cards/OwnFrame';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import type { ServerClient } from '../../platform/server/client';
import { ENDPOINTS } from '../../platform/server/endpoints';
import { announcementsFixture } from '../../platform/server/fixtures/announcements';
import { useServerAnswer } from '../../platform/server/useServerAnswer';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { FenixLarge } from './FenixLarge';
import { FenixMiddle } from './FenixMiddle';
import type { FenixPartProps } from './FenixParts';
import { FenixSmall } from './FenixSmall';
import { fromFenixView } from './fromFenixView';
import { DATA_KEY, REFRESH_MS, SEEN_KEY, SEEN_VERSION } from './stored';

const PREFIX = 'card.from-fenix.';

/** Each offered size and the part that draws it (FT-C3); a size not listed falls back to the small one. */
const PARTS: Record<string, ComponentType<FenixPartProps>> = {
  '3x2': FenixSmall,
  '4x2': FenixMiddle,
  '4x4': FenixLarge,
};

interface FromFenixCardProps {
  box: CardBox;
  /** Where the announcements come from (FT-C4); the app passes its client, tests one on a fake fetch. */
  client: ServerClient;
  /** Defaults to the app's store; tests pass the one their client keeps answers in. */
  store?: DeviceStore;
}

/** The container: owns the data, the seen ids, and the loading and failed states, and picks the part for the size. */
export function FromFenixCard({ box, client, store }: FromFenixCardProps) {
  const { last, now, hasFailed, refresh } = useServerAnswer({
    client,
    endpoint: ENDPOINTS.announcements,
    key: DATA_KEY,
    refreshMs: REFRESH_MS,
    store,
    preview: box.preview,
  });
  const { value: seenStored, setValue: setSeen } = useStoredValue<string[]>(SEEN_KEY, { version: SEEN_VERSION, store });
  const seen = Array.isArray(seenStored) ? seenStored : [];
  const Part = PARTS[box.size ?? '3x2'] ?? FenixSmall;

  // A preview with nothing saved shows the contract's fixture instead of the loading state; it never fetches.
  const shown = last ?? (box.preview ? { data: announcementsFixture, savedAt: now } : undefined);
  const view = fromFenixView({
    announcements: shown?.data,
    savedAt: shown?.savedAt,
    seen,
    now,
    hasFailed,
    language: box.language,
    t: box.t,
  });

  // Seen ids are kept only for items the server still lists, so the list cannot grow for ever.
  function keepSeen(ids: readonly string[]) {
    if (box.preview || !shown) return;
    const listed = new Set(shown.data.items.map((item) => item.id));
    setSeen([...new Set([...seen, ...ids])].filter((id) => listed.has(id)));
  }
  const markAllRead = () => keepSeen(view.items.map((item) => item.id));
  useCardCommand(box.id, 'refresh', refresh);
  useCardCommand(box.id, 'mark-read', markAllRead);

  const body = shown ? (
    <Part view={view} preview={box.preview === true} onOpened={(id) => keepSeen([id])} onMarkAllRead={markAllRead} />
  ) : hasFailed ? (
    <div className="flex h-full items-center">
      <Text size="sm" role="status">
        {box.t(`${PREFIX}unavailable`)}
      </Text>
    </div>
  ) : (
    <div className="flex h-full flex-col justify-between" role="status" aria-busy="true" aria-label={box.t(`${PREFIX}loading`)}>
      <Skeleton shape="line" className="h-3 w-16" />
      <Skeleton shape="line" className="h-5 w-32" />
      <Skeleton shape="line" className="h-3 w-12" />
    </div>
  );

  return (
    <OwnFrame surface={box.surface} color={box.surfaceColor}>
      <div className="relative z-10 size-full">{body}</div>
    </OwnFrame>
  );
}
