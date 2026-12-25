/**
 * Usage counting (FT-D1): on without asking, every event sent at once, nothing queued, nothing kept but the off switch,
 * a random visitor number and whether the extension was counted. The visitor number tells one browser from another and
 * nothing about who it is.
 */

import { currentLanguage } from '../language/useLanguage';
import { type ServerClient, serverClient } from '../server/client';
import { ENDPOINTS } from '../server/endpoints';
import type { UsageEvent, UsageRequest } from '../server/types';
import { deviceStore } from '../store/appDeviceStore';
import type { DeviceStore } from '../store/DeviceStore';
import { listTools } from '../tools/tools';

/** What the visitor answered: not asked, yes or no. Only "no" turns counting off. */
export type UsageChoice = 'unasked' | 'yes' | 'no';

export const CHOICE_KEY = 'privacy.usage';
export const VISITOR_KEY = 'privacy.visitor';
export const EXTENSION_KEY = 'privacy.extension';
export const USAGE_VERSION = 1;

/** Kept by earlier versions; removed from the device. */
const LEGACY_KEYS = ['privacy.tally', 'privacy.reports'];

/** The name a widget added by link or file is counted under. */
export const OUTSIDE = 'outside';

export type ToolFrom = 'tools-card' | 'tools-dialog' | 'search' | 'visitor-page';
export type HomeKind = 'visitor' | 'normal' | 'extension' | 'home';

const VISITOR_SHAPE = /^[0-9a-f]{16}$/;

export interface UsageDeps {
  /** Defaults to the app's store. */
  store?: DeviceStore;
  /** Defaults to the app's server client. */
  client?: ServerClient;
  /** The tools-list ids; defaults to the tools list. Any other id is dropped. */
  toolIds?: () => readonly string[];
  /** Defaults to the interface language kept in `store`. */
  language?: () => string;
  /** Fills the array with random bytes; defaults to `crypto.getRandomValues`. */
  random?: (bytes: Uint8Array) => Uint8Array;
}

/** The stored choice made safe to read: anything but yes or no is "unasked". */
export function readChoice(value: unknown): UsageChoice {
  return value === 'yes' || value === 'no' ? value : 'unasked';
}

export interface Usage {
  /** What the visitor answered. */
  choice: () => UsageChoice;
  /** False only after a "no". */
  enabled: () => boolean;
  /** Off stops at once and deletes the visitor number; on makes a new number at the next event. */
  setEnabled: (on: boolean) => void;
  /** An id that is not in the tools list is dropped. */
  toolOpened: (id: string, from: ToolFrom) => void;
  /** Sends the home opening and, as a request of its own, the interface language. */
  homeOpened: (kind: HomeKind) => void;
  /** `name` is the widget's id from our own list, or `outside` for one added by link or file. */
  widgetAdded: (name: string) => void;
  widgetRemoved: (name: string) => void;
  /** Once per device. */
  extensionInstalled: () => void;
}

export function createUsage({
  store = deviceStore,
  client = serverClient,
  toolIds = () => listTools().map((tool) => tool.id),
  language = () => currentLanguage(store),
  random = (bytes) => crypto.getRandomValues(bytes),
}: UsageDeps = {}): Usage {
  for (const key of LEGACY_KEYS) store.remove(key);

  const choice = () => readChoice(store.read<unknown>(CHOICE_KEY, { version: USAGE_VERSION }));
  const enabled = () => choice() !== 'no';

  function visitor(): string {
    const kept = store.read<unknown>(VISITOR_KEY, { version: USAGE_VERSION });
    if (typeof kept === 'string' && VISITOR_SHAPE.test(kept)) return kept;
    const made = Array.from(random(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    store.write(VISITOR_KEY, made, USAGE_VERSION);
    return made;
  }

  // No waiting and no retry: a failed send is lost. `keepalive` lets it finish while the page is being left.
  function send(events: UsageEvent[]) {
    if (!enabled()) return;
    const body: UsageRequest = { version: 1, visitor: visitor(), events };
    void client.call(ENDPOINTS.usage, { body, keepalive: true }).catch(() => undefined);
  }

  return {
    choice,
    enabled,
    setEnabled: (on) => {
      store.write(CHOICE_KEY, on ? 'yes' : 'no', USAGE_VERSION);
      if (!on) store.remove(VISITOR_KEY);
    },
    toolOpened: (id, from) => {
      if (toolIds().includes(id)) send([{ event: 'tool-opened', name: id, from }]);
    },
    homeOpened: (kind) => {
      send([{ event: 'home-opened', from: kind }]);
      send([{ event: 'language', from: language() }]);
    },
    widgetAdded: (name) => send([{ event: 'widget-added', name }]),
    widgetRemoved: (name) => send([{ event: 'widget-removed', name }]),
    extensionInstalled: () => {
      if (!enabled() || store.read<unknown>(EXTENSION_KEY, { version: USAGE_VERSION }) === true) return;
      store.write(EXTENSION_KEY, true, USAGE_VERSION);
      send([{ event: 'extension-installed' }]);
    },
  };
}

/** The app's usage counting. */
export const usage: Usage = createUsage();

/**
 * The name a widget is counted under: a built-in card by its id; a store widget by its id; one added by link or file as
 * `outside`. `hostCardId` is the card that runs widgets, `options` its copy's stored options.
 */
export function widgetName(cardId: string, options: unknown, hostCardId: string): string {
  if (cardId !== hostCardId) return cardId;
  const stored = typeof options === 'object' && options !== null ? (options as { id?: unknown; from?: unknown }) : {};
  return stored.from === 'store' && typeof stored.id === 'string' && stored.id !== '' ? stored.id : OUTSIDE;
}
