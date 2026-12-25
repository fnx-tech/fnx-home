import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { deviceStore } from '../../platform/store/appDeviceStore';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { DEFAULT_STYLE, isStyleId, STYLE_STORE_KEY, STYLE_STORE_VERSION, type StyleId } from './styleIds';
import { STYLE_LOADERS, STYLE_LOOK_LOADERS } from './styleLoaders';

const requested = new Map<StyleId, Promise<void>>();
const loaded = new Set<StyleId>();

// Whether the last style the visitor picked could not load. It lives here, not in a hook, because the page and the
// picker each call `useStyleChoice` and both must see the same failure.
let failed = false;
const failureListeners = new Set<() => void>();

function setFailed(next: boolean) {
  if (failed === next) return;
  failed = next;
  for (const listener of failureListeners) listener();
}

/** True while the style the visitor picked last could not load (offline); the page keeps the style it had. */
export function useStyleFailed(): boolean {
  return useSyncExternalStore(
    (listener) => {
      failureListeners.add(listener);
      return () => failureListeners.delete(listener);
    },
    () => failed,
    () => false,
  );
}

/** Loads one style's look entry and CSS, once. A failed load (offline) is forgotten so a later pick tries again. */
export function loadStyle(style: StyleId): Promise<void> {
  let pending = requested.get(style);
  if (!pending) {
    pending = STYLE_LOADERS[style]().then(
      () => {
        loaded.add(style);
      },
      (error: unknown) => {
        requested.delete(style);
        throw error;
      },
    );
    requested.set(style, pending);
  }
  return pending;
}

/** Registers the name and family of every style (JS only, no CSS) so the settings can list them. */
export function registerAllStyleLooks(): Promise<unknown> {
  return Promise.all(Object.values(STYLE_LOOK_LOADERS).map((load) => load()));
}

/** The stored style, or the default. */
function storedStyle(store: DeviceStore): StyleId {
  const value = store.read<StyleId>(STYLE_STORE_KEY, { version: STYLE_STORE_VERSION });
  return isStyleId(value) ? value : DEFAULT_STYLE;
}

/** Starts loading the stored style. Await it before the first render and the page opens in its style with no flash. */
export function loadStoredStyle(store: DeviceStore = deviceStore): Promise<void> {
  return loadStyle(storedStyle(store));
}

export interface UseStyleChoiceOptions {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseStyleChoiceReturn {
  /** The style for FenixAppProvider: the picked one once its CSS is in, the previous one until then (any loaded one if the first load failed). */
  style: StyleId;
  /** The picked style, which may still be loading. */
  picked: StyleId;
  setStyle: (style: StyleId) => void;
}

/** The style the visitor picked, kept on the device; only that style's CSS is fetched (FT-N2). */
export function useStyleChoice({ store = deviceStore }: UseStyleChoiceOptions = {}): UseStyleChoiceReturn {
  const { value, setValue } = useStoredValue<StyleId>(STYLE_STORE_KEY, { version: STYLE_STORE_VERSION, store });
  const picked = isStyleId(value) ? value : DEFAULT_STYLE;
  const [applied, setApplied] = useState<StyleId | undefined>(() => (loaded.has(picked) ? picked : undefined));
  // The style showing now, for putting the pick back when a new one cannot load.
  const showing = useRef(applied);

  useEffect(() => {
    let current = true;
    loadStyle(picked).then(
      () => {
        if (!current) return;
        showing.current = picked;
        setApplied(picked);
      },
      () => {
        if (!current) return;
        setFailed(true);
        // Put the pick back to the style that is showing, so the picker agrees with the page and the visitor can try again.
        if (showing.current !== undefined) store.write(STYLE_STORE_KEY, showing.current, STYLE_STORE_VERSION);
      },
    );
    return () => {
      current = false;
    };
  }, [picked, store]);

  // Before any style has loaded the picked one has no CSS yet: show a loaded style (the default) rather than a bare one.
  const fallback = loaded.has(DEFAULT_STYLE) ? DEFAULT_STYLE : picked;
  return {
    style: applied ?? fallback,
    picked,
    setStyle: (style) => {
      // A new pick starts clean; the notice stays up until then, even after the old style is put back.
      setFailed(false);
      setValue(style);
    },
  };
}
