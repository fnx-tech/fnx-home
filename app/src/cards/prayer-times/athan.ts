import { playChime } from './chime';

/** The muezzin choices. Fajr and Shia are listed but have no licensed recording yet: choosing one falls back to the chime. */
export const MUEZZIN_IDS = ['standard-1', 'standard-2', 'fajr', 'shia'] as const;
export type MuezzinId = (typeof MUEZZIN_IDS)[number];

/** What sounds at the prayer time. */
export const AT_PRAYER_IDS = ['chime', 'athan', 'nothing'] as const;
export type AtPrayerId = (typeof AT_PRAYER_IDS)[number];

export interface Recording {
  /** Served from public/athan/. */
  src: string;
  title: string;
  author: string;
  license: string;
  /** The Commons file page. */
  page: string;
}

/** The recordings we are licensed to ship (see public/athan/ATTRIBUTION.md). */
const RECORDINGS: Partial<Record<MuezzinId, Recording>> = {
  'standard-1': {
    src: '/athan/standard-1.mp3',
    title: 'The Adhan - Muslim Call to Prayer',
    author: 'Atcovi',
    license: 'CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3',
  },
  'standard-2': {
    src: '/athan/standard-2.ogg',
    title: 'Beautiful adhan',
    author: 'Adam-synagda',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg',
  },
};

export function isMuezzinId(value: unknown): value is MuezzinId {
  return typeof value === 'string' && (MUEZZIN_IDS as readonly string[]).includes(value);
}

export function isAtPrayerId(value: unknown): value is AtPrayerId {
  return typeof value === 'string' && (AT_PRAYER_IDS as readonly string[]).includes(value);
}

/** The recording for a muezzin, or undefined while there is none (Fajr, Shia). */
export function recordingOf(id: MuezzinId): Recording | undefined {
  return RECORDINGS[id];
}

/** What actually sounds at the prayer time: the athan only when its recording exists, else the chime. */
export function soundAtPrayer(atPrayer: AtPrayerId, muezzin: MuezzinId): 'athan' | 'chime' | 'nothing' {
  if (atPrayer !== 'athan') return atPrayer;
  return recordingOf(muezzin) ? 'athan' : 'chime';
}

// One element per recording, made on first use so that opening the page loads no audio.
const elements = new Map<MuezzinId, HTMLAudioElement>();
let current: HTMLAudioElement | null = null;
const listeners = new Set<() => void>();

function setCurrent(next: HTMLAudioElement | null) {
  current = next;
  for (const listener of listeners) listener();
}

function elementOf(id: MuezzinId): HTMLAudioElement | null {
  const recording = recordingOf(id);
  if (!recording || typeof Audio === 'undefined') return null;
  let element = elements.get(id);
  if (!element) {
    element = new Audio(recording.src);
    element.addEventListener('ended', () => {
      if (current === element) setCurrent(null);
    });
    elements.set(id, element);
  }
  return element;
}

/** Starts fetching a recording when the visitor picks it, so the first play does not wait. Never called on mount. */
export function preloadAthan(id: MuezzinId): void {
  const element = elementOf(id);
  if (element) element.preload = 'auto';
  element?.load();
}

export function isAthanPlaying(): boolean {
  return current !== null;
}

export function stopAthan(): void {
  if (!current) return;
  current.pause();
  current.currentTime = 0;
  setCurrent(null);
}

/** Plays the athan at the volume (0 to 100). A recording that does not exist yet gives the chime. A browser that blocks audio before a click rejects: then nothing sounds and nothing is raised. */
export function playAthan(id: MuezzinId, volume: number): void {
  const element = elementOf(id);
  if (!element) {
    playChime();
    return;
  }
  stopAthan();
  element.volume = Math.min(1, Math.max(0, volume / 100));
  setCurrent(element);
  try {
    element.play().catch(() => {
      if (current === element) setCurrent(null);
    });
  } catch {
    setCurrent(null);
  }
}

/** For tests: forgets the loaded elements and stops. */
export function forgetAthan(): void {
  stopAthan();
  elements.clear();
}

/** Calls `listener` whenever the playing state changes; returns the way to stop. */
export function subscribeAthan(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
