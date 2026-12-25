import { useEffect, useRef, useState } from 'react';
import { useLocation } from '../../platform/places/useLocation';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import type { Forecast, WeatherClient } from '../../platform/weather/types';
import {
  DATA_KEY,
  DATA_VERSION,
  PLACE_KEY,
  placeKeyOf,
  REFRESH_MS,
  type StoredForecast,
  type StoredPlace,
  upgradeStoredForecast,
} from './stored';

interface Attempt {
  placeKey: string;
  /** When the try started, in milliseconds. */
  at: number;
  phase: 'loading' | 'failed' | 'done';
}

export interface UseWeatherOptions {
  client: WeatherClient;
  /** Defaults to the app's store; tests pass one built on the memory backend. */
  store?: DeviceStore;
  /** A still picture (the gallery): no fetch and no timer, only the saved answer. */
  preview?: boolean;
}

export interface UseWeatherReturn {
  place: StoredPlace;
  /** The last answer for the current place and when it was fetched; undefined before the first one. */
  last: { forecast: Forecast; savedAt: number } | undefined;
  /** The current time in milliseconds, renewed every minute. */
  now: number;
  isLoading: boolean;
  /** True when the last try for this place failed. */
  hasFailed: boolean;
  isLocating: boolean;
  /** True after the visitor refused (or the device could not give) their location. */
  isLocationDenied: boolean;
  locateMe: () => void;
  /** Fetches again now, whatever the time since the last try (the card's right-click menu); does nothing while a try runs or in a preview. */
  refresh: () => void;
}

/**
 * The card's data: the place (Baghdad until the visitor gives their location), the last answer kept on the device,
 * and the fetch through the client. It fetches when there is no answer for the place, and again 30 minutes after
 * the last try; a failed try keeps the last answer.
 */
export function useWeather({ client, store, preview = false }: UseWeatherOptions): UseWeatherReturn {
  const { location: place, setLocation: setPlace } = useLocation({ store, legacyKey: PLACE_KEY });
  const {
    value: storedData,
    savedAt,
    setValue: setData,
  } = useStoredValue<StoredForecast>(DATA_KEY, {
    version: DATA_VERSION,
    upgrade: upgradeStoredForecast,
    store,
  });
  const placeKey = placeKeyOf(place);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (preview) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [preview]);

  const [attempt, setAttempt] = useState<Attempt>();
  const [isLocating, setIsLocating] = useState(false);
  const [isLocationDenied, setIsLocationDenied] = useState(false);
  const [isForced, setIsForced] = useState(false);
  const aborter = useRef<AbortController>(undefined);

  const last = storedData?.placeKey === placeKey && savedAt !== undefined ? { forecast: storedData.forecast, savedAt } : undefined;
  const thisAttempt = attempt?.placeKey === placeKey ? attempt : undefined;
  const lastTriedAt = Math.max(last?.savedAt ?? 0, thisAttempt?.at ?? 0);
  const isLoading = thisAttempt?.phase === 'loading';
  const isDue = !preview && !isLoading && (isForced || now - lastTriedAt >= REFRESH_MS);

  // A change of place drops the try still running for the old one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: placeKey is the trigger, the cleanup reads the ref.
  useEffect(() => () => aborter.current?.abort(), [placeKey]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a try starts when it falls due; the other values are read at that moment.
  useEffect(() => {
    if (!isDue) return;
    const controller = new AbortController();
    aborter.current = controller;
    const at = Date.now();
    setIsForced(false);
    setAttempt({ placeKey, at, phase: 'loading' });
    client
      .forecast(place, controller.signal)
      .then((forecast) => {
        if (controller.signal.aborted) return;
        setData({ placeKey, forecast });
        setAttempt({ placeKey, at, phase: 'done' });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAttempt({ placeKey, at, phase: 'failed' });
      });
  }, [isDue, placeKey]);

  function locateMe() {
    setIsLocating(true);
    setIsLocationDenied(false);
    client
      .locate()
      .then((found) => setPlace({ kind: 'device', latitude: found.latitude, longitude: found.longitude }))
      .catch(() => setIsLocationDenied(true))
      .finally(() => setIsLocating(false));
  }

  const refresh = () => setIsForced(true);

  return { place, last, now, isLoading, hasFailed: thisAttempt?.phase === 'failed', isLocating, isLocationDenied, locateMe, refresh };
}
