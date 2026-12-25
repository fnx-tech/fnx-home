import { deviceStore } from '../../platform/store/appDeviceStore';
import type { DeviceStore } from '../../platform/store/DeviceStore';
import { useStoredValue } from '../../platform/store/useStoredValue';
import { BACKGROUND_ENGINES, DEFAULT_ENGINE, findEngine } from './backgroundEngines';
import {
  BACKGROUND_STORE_KEY,
  BACKGROUND_STORE_VERSION,
  type BackgroundState,
  DEFAULT_BACKGROUND_STATE,
  engineSettings,
  isBackgroundState,
  savedSettings,
  stateFromOldSky,
  upgradeBackground,
} from './backgroundStore';

export interface UseBackgroundOptions {
  /** Defaults to the app's store. */
  store?: DeviceStore;
}

export interface UseBackgroundReturn {
  /** The engine in use; the default one when the saved engine's folder is gone. */
  engineId: string;
  /** Makes an engine the one in use. Every engine's settings stay. False when it could not be saved. */
  setEngine: (id: string) => boolean;
  /** An engine's settings: as saved, upgraded, or its defaults. Undefined for an engine that does not exist. */
  settingsOf: <V = unknown>(id: string) => V;
  /** Saves an engine's settings, whether or not it is in use. False when they could not be kept, or the engine does not exist. */
  setSettings: (id: string, value: unknown) => boolean;
}

/**
 * The visitor's background kept on the device: which engine draws the page, and every engine's own settings. With nothing
 * saved it carries over the visitor's old sky choice (key `sky`), and falls back to the default engine.
 */
export function useBackground({ store = deviceStore }: UseBackgroundOptions = {}): UseBackgroundReturn {
  const { value, setValue } = useStoredValue<BackgroundState>(BACKGROUND_STORE_KEY, {
    version: BACKGROUND_STORE_VERSION,
    upgrade: upgradeBackground,
    store,
  });
  const state = isBackgroundState(value) ? value : (stateFromOldSky(store) ?? DEFAULT_BACKGROUND_STATE);
  const fallback = findEngine(DEFAULT_ENGINE) ? DEFAULT_ENGINE : (BACKGROUND_ENGINES[0]?.id ?? DEFAULT_ENGINE);

  function update(change: (base: BackgroundState) => BackgroundState): boolean {
    return setValue((stored) => change(isBackgroundState(stored) ? stored : state));
  }

  return {
    engineId: findEngine(state.engine) ? state.engine : fallback,
    setEngine: (id) => (findEngine(id) ? update((base) => ({ ...base, engine: id })) : false),
    settingsOf: <V>(id: string) => {
      const engine = findEngine(id);
      return (engine ? engineSettings(engine, state.settings[id]) : undefined) as V;
    },
    setSettings: (id, next) => {
      const engine = findEngine(id);
      if (!engine) return false;
      return update((base) => ({ ...base, settings: { ...base.settings, [id]: savedSettings(engine, next) } }));
    },
  };
}
