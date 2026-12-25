import type { DeviceStore } from '../../platform/store/DeviceStore';
import { DEFAULT_SKY, isSkyId } from '../sky/skyIds';
import {
  type BackgroundLibrary,
  isBackgroundChoice,
  isBackgroundLibrary,
  libraryFromChoice,
  skyLibraryFromOldKey,
} from './backgroundChoice';
import type { BackgroundEngine } from './backgroundEngine';
import { DEFAULT_ENGINE } from './backgroundEngines';
import type { DayNightValue } from './engines/day-night/engine';
import type { StaticValue } from './engines/static/engine';
import type { VideoValue } from './engines/video/engine';

/** Where the background is kept in the device store, and the version of its shape (1: one choice; 2: a library; 3: engines). */
export const BACKGROUND_STORE_KEY = 'look.background';
export const BACKGROUND_STORE_VERSION = 3;

/** One engine's saved settings, with the version of the engine's shape they were saved under. */
export interface StoredEngineSettings {
  version: number;
  value: unknown;
}

/** The engine in use, and every engine's own settings by engine id, so switching engines loses nothing. */
export interface BackgroundState {
  engine: string;
  settings: Record<string, unknown>;
}

export const DEFAULT_BACKGROUND_STATE: BackgroundState = { engine: DEFAULT_ENGINE, settings: {} };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isBackgroundState(value: unknown): value is BackgroundState {
  return isObject(value) && typeof value.engine === 'string' && value.engine !== '' && isObject(value.settings);
}

function isStoredEngineSettings(value: unknown): value is StoredEngineSettings {
  return isObject(value) && typeof value.version === 'number' && 'value' in value;
}

// The settings of the three engines that version 2 becomes, under each engine's first version.
const FIRST_VERSION = 1;

/** A version 2 library as engines: its pictures to static, its videos to video, its scene to day-night; `current` picks the engine. */
export function stateFromLibrary(library: BackgroundLibrary): BackgroundState {
  const { current, pictures, videos } = library;
  const isPicture = pictures.some((item) => item.id === current);
  const isVideo = videos.some((item) => item.id === current);
  const staticCurrent = isPicture ? current : pictures[0]?.id;
  const videoCurrent = isVideo ? current : videos[0]?.id;
  const staticValue: StaticValue = staticCurrent === undefined ? { pictures } : { current: staticCurrent, pictures };
  const videoValue: VideoValue = videoCurrent === undefined ? { videos } : { current: videoCurrent, videos };
  const dayNightValue: DayNightValue = { scene: isSkyId(current) ? current : DEFAULT_SKY };
  const settings: Record<string, StoredEngineSettings> = { 'day-night': { version: FIRST_VERSION, value: dayNightValue } };
  if (pictures.length > 0) settings.static = { version: FIRST_VERSION, value: staticValue };
  if (videos.length > 0) settings.video = { version: FIRST_VERSION, value: videoValue };
  return { engine: isPicture ? 'static' : isVideo ? 'video' : 'day-night', settings };
}

/**
 * Brings a value saved under an older version up to version 3: version 1 (one choice) becomes a library first, and a version 2
 * library becomes the engines' settings, so no picture, video or scene the visitor kept is lost. The old `sky` key is
 * `stateFromOldSky`, because a store upgrade cannot cross keys.
 */
export function upgradeBackground(old: unknown): BackgroundState {
  if (isBackgroundLibrary(old)) return stateFromLibrary(old);
  if (isBackgroundChoice(old)) return stateFromLibrary(libraryFromChoice(old));
  return DEFAULT_BACKGROUND_STATE;
}

/** The sky the visitor picked before backgrounds existed (key `sky`), as the day-night engine; undefined when there is none. */
export function stateFromOldSky(store: DeviceStore): BackgroundState | undefined {
  const library = skyLibraryFromOldKey(store);
  return library ? stateFromLibrary(library) : undefined;
}

/** An engine's settings from what is saved for it: as saved under its version, upgraded from an older one, checked by its `read`, else its defaults. */
export function engineSettings<V>(engine: BackgroundEngine<V>, saved: unknown): V {
  if (!isStoredEngineSettings(saved)) return engine.defaults;
  if (saved.version > engine.version || (saved.version < engine.version && !engine.upgrade)) return engine.defaults;
  try {
    const current =
      saved.version === engine.version ? saved.value : (engine.upgrade as NonNullable<typeof engine.upgrade>)(saved.value, saved.version);
    return engine.read ? (engine.read(current) ?? engine.defaults) : (current as V);
  } catch {
    return engine.defaults;
  }
}

/** What is saved for an engine's settings `value` under its current version. */
export function savedSettings<V>(engine: BackgroundEngine<V>, value: V): StoredEngineSettings {
  return { version: engine.version, value };
}
