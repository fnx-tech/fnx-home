import { Skeleton, Text, useReducedMotion } from '@fenix/ui';
import type { ComponentType, ReactNode } from 'react';
import type { CardBox } from '../../platform/cards/types';
import { useCardCommand } from '../../platform/cards/useCardCommand';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import type { WeatherClient } from '../../platform/weather/types';
import { PREVIEW_FORECAST } from './previewSample';
import { useWeather } from './useWeather';
import { WeatherLarge } from './WeatherLarge';
import { WeatherMiddle } from './WeatherMiddle';
import { WeatherSky } from './WeatherSky';
import { WeatherSmall } from './WeatherSmall';
import { WeatherTall } from './WeatherTall';
import type { WeatherPartProps } from './weatherParts';
import { weatherSkyAt } from './weatherScene';
import { weatherView } from './weatherView';

const PREFIX = 'card.weather.';

/** Each offered size and the part that draws it (FT-C3 and its 4×6 exception, K2); a size not listed falls back to the small one. */
const PARTS: Record<string, ComponentType<WeatherPartProps>> = {
  '3x2': WeatherSmall,
  '4x2': WeatherMiddle,
  '4x4': WeatherLarge,
  '4x6': WeatherTall,
};

interface WeatherCardProps {
  box: CardBox;
  /** Where the weather and the location come from (FT-C4); the app passes its client, tests a mock. */
  client: WeatherClient;
  /** Defaults to the app's store; tests pass one built on the memory backend. */
  store?: DeviceStore;
}

/** The container: owns the data, the loading and failed states, and draws the card's own sky behind the size's part. */
export function WeatherCard({ box, client, store }: WeatherCardProps) {
  const { place, last, now, hasFailed, isLocating, isLocationDenied, locateMe, refresh } = useWeather({
    client,
    store,
    preview: box.preview,
  });
  useCardCommand(box.id, 'refresh', refresh);
  const isReducedMotion = useReducedMotion();
  const Part = PARTS[box.size ?? '3x2'] ?? WeatherSmall;

  // A preview with nothing saved shows the built-in sample instead of the loading state; it never fetches.
  const shown = last ?? (box.preview ? { forecast: PREVIEW_FORECAST, savedAt: now } : undefined);

  const view =
    shown &&
    weatherView({
      forecast: shown.forecast,
      place,
      savedAt: shown.savedAt,
      now,
      hasFailed,
      language: box.language,
      t: box.t,
      isSample: !last,
    });

  let body: ReactNode;
  if (view) {
    const locate = {
      onLocate: locateMe,
      isLocating,
      note: isLocationDenied ? box.t(`${PREFIX}location-denied`) : undefined,
    };
    body = <Part view={view} locate={locate} />;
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
        <Skeleton shape="line" className="h-8 w-16" />
        <div className="flex flex-col gap-1">
          <Skeleton shape="line" className="h-4 w-24" />
          <Skeleton shape="line" className="h-3 w-16" />
        </div>
      </div>
    );
  }

  // Transparent and a picked colour are the visitor's own fill: the sky is left out.
  const hasSky = box.surface !== 'transparent' && box.surface !== 'color';
  const sky = hasSky && (
    <WeatherSky scene={weatherSkyAt(now, shown?.forecast)} w={box.w} h={box.h} isAnimated={!box.preview && !isReducedMotion} />
  );
  const content = <div className="relative z-10 size-full">{body}</div>;

  // Under Solid the platform's Card is the frame (and the sky fills it, as before).
  if (box.surface === 'solid') {
    return (
      <>
        {sky}
        {content}
      </>
    );
  }
  return (
    <WeatherFrame surface={box.surface ?? 'default'} color={box.surfaceColor}>
      {sky}
      {content}
    </WeatherFrame>
  );
}

/**
 * The card's own design: a window onto the sky of the place. The sky, on the card colour, is the surface (it moves on with `now` once a minute
 * and holds still in a preview and under reduced motion); a pale sheen at the top and a fine light edge make it glass. A
 * picked colour (the visitor's own, B1 a2, FT-C7 b) fills the same window with no sky; Transparent keeps only the content,
 * in the same place, so the size and edges match Default.
 */
function WeatherFrame({ surface, color, children }: { surface: string; color?: string; children: ReactNode }) {
  const clear = surface === 'transparent';
  const fill = surface === 'color' ? color : undefined;
  return (
    <div
      className={`relative isolate size-full overflow-hidden rounded-cards-3xl p-3${clear ? '' : ' shadow-surface'}${surface === 'default' ? ' bg-cards-surface' : ''}`}
      style={fill ? { backgroundColor: fill } : undefined}
      data-part="frame"
      data-surface={clear ? 'none' : fill ? 'colour' : 'sky'}
    >
      {children}
      {surface === 'default' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-0 h-1/2 bg-linear-to-b from-background/30 to-transparent dark:from-text/6"
          data-part="sheen"
        />
      )}
      {!clear && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] border border-cards-line"
          data-part="edge"
        />
      )}
    </div>
  );
}
