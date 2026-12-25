import type { ComponentType } from 'react';
import type { CardOutsideAddress } from '../../platform/cards/types';
import type { Language } from '../../platform/language/languages';
import type { StoreUpgrade } from '../../platform/store/DeviceStore';

/** An engine's own words (its folder's words/en.json and ar.json); `{name}` in a word is replaced by `values.name`. */
export type EngineWords = (key: string, values?: Record<string, string>) => string;

export interface BackgroundSettingsProps<V> {
  value: V;
  /** Saves the engine's new settings at once. False when they could not be kept on the device. */
  onChange: (next: V) => boolean;
  t: EngineWords;
  language: Language;
  /** Makes this engine the page background; called after `onChange` when a setting is chosen as "use". */
  onUse?: () => void;
}

export interface BackgroundRenderProps<V> {
  value: V;
  isDark: boolean;
  reducedMotion: boolean;
}

export interface BackgroundPreviewProps<V> {
  value: V;
  isDark: boolean;
}

/**
 * One kind of page background, kept in its own folder `engines/<id>/engine.tsx` as `export const engine = defineBackgroundEngine(...)`.
 * The registry finds it; nothing else lists engines.
 */
export interface BackgroundEngine<V> {
  /** The folder's name. */
  id: string;
  /** Keys in the engine's own words. */
  nameKey: string;
  descriptionKey: string;
  /** Where the engine stands in the registry and the dialog's list: lowest first. */
  order: number;
  /** The version of the settings' shape; `upgrade` brings a value saved under an older one up to it. */
  version: number;
  defaults: V;
  /** The outside addresses the engine contacts, each with its reason and when (FT-C5); none when it contacts nothing. */
  outside?: readonly CardOutsideAddress[];
  upgrade?: StoreUpgrade<V>;
  /** Checks the stored settings (already upgraded); undefined means the engine's defaults. */
  read?: (value: unknown) => V | undefined;
  /** True when the settings leave nothing to draw; the page then shows the default engine instead of a plain page. */
  isEmpty?: (value: V) => boolean;
  /** Drawn in the dialog while this engine is shown. */
  Settings: ComponentType<BackgroundSettingsProps<V>>;
  /** The full-page layer: fixed, inset 0, below every sibling (`BackgroundLayer`), never taking a pointer. */
  Render: ComponentType<BackgroundRenderProps<V>>;
  /** Fills its box: small in the engine list, large in the dialog's preview. */
  Preview: ComponentType<BackgroundPreviewProps<V>>;
  /** True when the engine has light and dark variants; the dialog then previews both. */
  usesColourMode: boolean;
}

export function defineBackgroundEngine<V>(engine: BackgroundEngine<V>): BackgroundEngine<V> {
  return engine;
}
