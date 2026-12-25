import type { DeviceStore } from '../../platform/store/DeviceStore';
import type { FolderInfo } from '../../platform/store/folderArea';
import { DEFAULT_SKY, isSkyId, SKY_STORE_KEY, SKY_STORE_VERSION, type SkyId } from '../sky/skyIds';

// The shapes `look.background` had before engines (version 1: one choice; version 2: a library), read only to upgrade them, and
// the picture and video items the static and video engines still keep.

/** A picture's place: a web address, or a file kept in the file area. */
export type PictureSource = { url: string } | { file: string };

export type BackgroundChoice =
  | { kind: 'scene'; id: SkyId }
  /** One slot set means both. */
  | { kind: 'picture'; light?: PictureSource; dark?: PictureSource }
  /** A file in the file area. */
  | { kind: 'video'; file: string };

/** A picture of the visitor's: a light and a dark slot, one set means both. */
export interface BackgroundPicture {
  id: string;
  light?: PictureSource;
  dark?: PictureSource;
}

/** A video of the visitor's: a file in the file area. */
export interface BackgroundVideo {
  id: string;
  file: string;
}

/** Everything the visitor kept, and which one is in use: `current` is a scene id, a picture id or a video id. */
export interface BackgroundLibrary {
  current: string;
  pictures: BackgroundPicture[];
  videos: BackgroundVideo[];
}

/** Version 2's empty library. */
export const DEFAULT_LIBRARY: BackgroundLibrary = { current: DEFAULT_SKY, pictures: [], videos: [] };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A web address a page may show: http or https only. */
export function isWebAddress(text: string): boolean {
  try {
    const { protocol } = new URL(text);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function isPictureSource(value: unknown): value is PictureSource {
  if (!isObject(value)) return false;
  if (typeof value.url === 'string') return isWebAddress(value.url);
  return typeof value.file === 'string' && value.file !== '';
}

export function isBackgroundChoice(value: unknown): value is BackgroundChoice {
  if (!isObject(value)) return false;
  if (value.kind === 'scene') return isSkyId(value.id);
  if (value.kind === 'video') return typeof value.file === 'string' && value.file !== '';
  if (value.kind === 'picture') {
    const { light, dark } = value;
    if (light !== undefined && !isPictureSource(light)) return false;
    if (dark !== undefined && !isPictureSource(dark)) return false;
    return light !== undefined || dark !== undefined;
  }
  return false;
}

export function isBackgroundPicture(value: unknown): value is BackgroundPicture {
  if (!isObject(value) || typeof value.id !== 'string' || value.id === '') return false;
  const { light, dark } = value;
  if (light !== undefined && !isPictureSource(light)) return false;
  if (dark !== undefined && !isPictureSource(dark)) return false;
  return light !== undefined || dark !== undefined;
}

export function isBackgroundVideo(value: unknown): value is BackgroundVideo {
  return isObject(value) && typeof value.id === 'string' && value.id !== '' && typeof value.file === 'string' && value.file !== '';
}

export function isBackgroundLibrary(value: unknown): value is BackgroundLibrary {
  return (
    isObject(value) &&
    typeof value.current === 'string' &&
    Array.isArray(value.pictures) &&
    value.pictures.every(isBackgroundPicture) &&
    Array.isArray(value.videos) &&
    value.videos.every(isBackgroundVideo)
  );
}

/** A version 1 choice as a library: a picture or a video becomes its first item and the current one. */
export function libraryFromChoice(choice: BackgroundChoice, newId: () => string = () => crypto.randomUUID()): BackgroundLibrary {
  if (choice.kind === 'scene') return { current: choice.id, pictures: [], videos: [] };
  const id = newId();
  if (choice.kind === 'video') return { current: id, pictures: [], videos: [{ id, file: choice.file }] };
  const picture: BackgroundPicture = { id };
  if (choice.light) picture.light = choice.light;
  if (choice.dark) picture.dark = choice.dark;
  return { current: id, pictures: [picture], videos: [] };
}

/** The sky the visitor picked before backgrounds existed (key `sky`, a plain sky id), as a library; undefined when there is none. */
export function skyLibraryFromOldKey(store: DeviceStore): BackgroundLibrary | undefined {
  const sky = store.read<unknown>(SKY_STORE_KEY, { version: SKY_STORE_VERSION });
  return isSkyId(sky) ? { current: sky, pictures: [], videos: [] } : undefined;
}

/** Ids of the files in the file area that a picture or a video points at. */
export function filesOf(item: BackgroundPicture | BackgroundVideo): string[] {
  if ('file' in item) return [item.file];
  return [item.light, item.dark].flatMap((slot) => (slot && 'file' in slot ? [slot.file] : []));
}

/** The saved folder when it names one (an id, a name and a count); anything else is no folder. */
export function readFolderChoice(value: unknown): Pick<FolderInfo, 'id' | 'name' | 'count'> | undefined {
  if (!isObject(value)) return undefined;
  const { id, name, count } = value;
  return typeof id === 'string' && id !== '' && typeof name === 'string' && typeof count === 'number' && Number.isFinite(count)
    ? { id, name, count }
    : undefined;
}
