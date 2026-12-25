export type Preset = 'calendar' | 'onedrive' | 'custom';

/** What the visitor sets on this card: a quick-start service (a hint only, it never restricts), the address they pasted and a name for the frame. */
export interface EmbedOptions {
  preset: Preset;
  address: string;
  name: string;
}

export const OPTIONS_VERSION = 1;
export const DEFAULT_OPTIONS: EmbedOptions = { preset: 'calendar', address: '', name: '' };
export const PRESETS: readonly Preset[] = ['calendar', 'onedrive', 'custom'];

/** The options as stored, made safe to read: a missing or broken field takes its default. */
export function readOptions(value: unknown): EmbedOptions {
  if (typeof value !== 'object' || value === null) return DEFAULT_OPTIONS;
  const raw = value as Record<string, unknown>;
  return {
    preset: PRESETS.includes(raw.preset as Preset) ? (raw.preset as Preset) : DEFAULT_OPTIONS.preset,
    address: typeof raw.address === 'string' ? raw.address : '',
    name: typeof raw.name === 'string' ? raw.name : '',
  };
}

/** One sandbox for every page: it runs scripts and keeps its origin, submits forms and opens links outside the frame; never top navigation, downloads or modals. */
export const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

/** The address to frame: any valid https address, whatever the preset. Undefined when empty, not a URL or not https. */
export function embedAddress(options: Pick<EmbedOptions, 'address'> | undefined): string | undefined {
  const raw = typeof options?.address === 'string' ? options.address.trim() : undefined;
  if (!raw) return undefined;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  return url.protocol === 'https:' ? url.href : undefined;
}
