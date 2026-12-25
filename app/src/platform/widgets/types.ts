/** The shapes of `store.json`, a widget's `widget.json` and the frame's messages (`contracts/widget-frame.md`). */

export interface Names {
  en: string;
  ar: string;
}

/** A box in grid cells. */
export interface WidgetSize {
  w: number;
  h: number;
}

/** One outside address a widget contacts, shown to the visitor before adding it. */
export interface OutsideAddress {
  address: string;
  reason: Names;
  when: string;
}

export type WidgetStorage = 'none' | 'fenix' | 'own';

/** What `widget.json` holds; the fields are fixed by the widgets rulebook (`widget.schema.json`). */
export interface WidgetInfo {
  id: string;
  name: Names;
  author: string;
  sizes: WidgetSize[];
  outside: OutsideAddress[];
  storage: WidgetStorage;
  version: string;
  entry: string;
  /** True when the widget wants the shared React file in its frame; absent means off. */
  react?: boolean;
}

/** One language's words file: keys to text, nested objects allowed. */
export interface WidgetWordsFile {
  [key: string]: string | WidgetWordsFile;
}

/** Both words files of a widget; a language the widget did not supply is empty. */
export interface WidgetWords {
  en: WidgetWordsFile;
  ar: WidgetWordsFile;
}

export type Tier = 'stable' | 'beta';

/** One built version of a widget in the list of versions. */
export interface StoreVersion {
  version: string;
  /** The widget's file under the store's address: `<id>/<version>.js`. */
  file: string;
  /** The icon under the store's address: `<id>/<version>.svg`. */
  icon: string;
  /** 64 lowercase hex characters, the fingerprint of the file. */
  sha256: string;
}

/** One version of a widget with what the store shows before it is added. */
export interface StoreEntry extends StoreVersion {
  name: Names;
  author: string;
  sizes: WidgetSize[];
  outside: OutsideAddress[];
}

/** A widget in the store: `beta` is its newest version that is not withdrawn, `stable` the reviewed one or null. */
export interface StoreWidget {
  id: string;
  /** The GitHub account that owns the widget's repository, from the pointer file's repo. */
  owner: string;
  beta: StoreEntry;
  stable: StoreEntry | null;
  /** Every version that is not withdrawn, oldest first. */
  versions: StoreVersion[];
}

/** A widget (no `version`) or one version of it that every homepage must remove. */
export interface Withdrawn {
  id: string;
  version?: string;
  reason: string;
}

export interface Collection {
  id: string;
  name: Names;
  /** Widget ids; an id the store does not list is skipped by whoever reads the collection. */
  widgets: string[];
}

export interface Store {
  storeVersion: 1;
  widgets: StoreWidget[];
  withdraw: Withdrawn[];
  collections: Collection[];
}

/** The message `type` texts; they are the ones in the pinned `messages.json`. */
export const FRAME_MESSAGE = {
  ready: 'fnx:ready',
  settings: 'fnx:settings',
  size: 'fnx:size',
  language: 'fnx:language',
  theme: 'fnx:theme',
  save: 'fnx:save',
} as const;

/** The most a "save my settings" message may carry, as JSON text in bytes. */
export const SETTINGS_LIMIT_BYTES = 64 * 1024;

export interface ReadyMessage {
  type: typeof FRAME_MESSAGE.ready;
}

export interface SaveMessage {
  type: typeof FRAME_MESSAGE.save;
  settings: Record<string, unknown>;
}

export interface SettingsMessage {
  type: typeof FRAME_MESSAGE.settings;
  settings: Record<string, unknown>;
}

export interface SizeMessage {
  type: typeof FRAME_MESSAGE.size;
  /** "WxH" in grid cells. */
  size: string;
  w: number;
  h: number;
}

export interface LanguageMessage {
  type: typeof FRAME_MESSAGE.language;
  code: 'en' | 'ar';
  direction: 'ltr' | 'rtl';
}

export interface ThemeMessage {
  type: typeof FRAME_MESSAGE.theme;
  mode: 'light' | 'dark';
  /** The page's CSS variables by name. */
  variables: Record<string, string>;
}

/** What a widget may say to the frame. */
export type WidgetMessage = ReadyMessage | SaveMessage;

/** What the homepage may say to the frame. */
export type HostMessage = SettingsMessage | SizeMessage | LanguageMessage | ThemeMessage;
