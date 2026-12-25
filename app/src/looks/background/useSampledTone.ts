import { createContext, type RefObject, useContext, useEffect, useState } from 'react';
import type { BackdropTone } from '../../platform/cards/useBackdrop';

/**
 * Below this relative luminance a background reads as dark: the point where near-white text and near-black text have the
 * same contrast on it (WCAG's formula; 0.179 for pure white and black).
 */
export const DARK_BELOW = 0.179;

export const toneOfLuminance = (luminance: number): BackdropTone => (luminance < DARK_BELOW ? 'dark' : 'light');

const linear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** The mean relative luminance of RGBA pixels. */
export function meanLuminance(pixels: ArrayLike<number>): number {
  let sum = 0;
  let count = 0;
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    sum += 0.2126 * linear(pixels[at] ?? 0) + 0.7152 * linear(pixels[at + 1] ?? 0) + 0.0722 * linear(pixels[at + 2] ?? 0);
    count += 1;
  }
  return count === 0 ? 0 : sum / count;
}

/** The side of the small copy a picture or frame is drawn into: enough for an average, cheap to read. */
const SAMPLE = 16;

/** The mean luminance of a loaded picture or video frame, or undefined when the browser does not let the page read it (another site without CORS). */
function drawnLuminance(source: CanvasImageSource): number | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;
  try {
    context.drawImage(source, 0, 0, SAMPLE, SAMPLE);
    return meanLuminance(context.getImageData(0, 0, SAMPLE, SAMPLE).data);
  } catch {
    return undefined;
  }
}

/** The luminance of a CSS colour (a mosaic's plain tile), drawn by the canvas so every colour format reads. */
function colourLuminance(colour: string): number | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.fillStyle = colour;
  context.fillRect(0, 0, 1, 1);
  return meanLuminance(context.getImageData(0, 0, 1, 1).data);
}

/** Each address's luminance, measured once: `null` when it could not be read. */
const measured = new Map<string, number | null>();
const asking = new Set<string>();

/** A picture from another site, asked for again with CORS (the one already shown cannot be read); `onDone` runs when it is measured. */
function measureWithCors(src: string, onDone: () => void) {
  if (asking.has(src)) return;
  asking.add(src);
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    measured.set(src, drawnLuminance(image) ?? null);
    onDone();
  };
  image.onerror = () => {
    measured.set(src, null);
    onDone();
  };
  image.src = src;
}

/** How much a picture shows: its inline opacity (a crossfade's target), else fully. */
const weightOf = (element: HTMLElement) => {
  const opacity = Number.parseFloat(element.style.opacity);
  return Number.isNaN(opacity) ? 1 : opacity;
};

/**
 * The luminance of the pictures, videos and plain colour fills inside `root`, weighted by how much each shows; undefined when none is ready or
 * none could be read. `onLater` runs when a picture that had to be asked for again has been measured.
 */
export function sampleLuminance(root: ParentNode, onLater: () => void): number | undefined {
  let sum = 0;
  let weights = 0;
  for (const element of root.querySelectorAll<HTMLElement>('img, video, [style*="background-color"]')) {
    const weight = weightOf(element);
    if (weight <= 0) continue;
    let luminance: number | undefined;
    if (element instanceof HTMLImageElement) {
      if (!element.complete || element.naturalWidth === 0) continue;
      const src = element.currentSrc || element.src;
      if (!measured.has(src)) {
        const own = drawnLuminance(element);
        if (own === undefined) measureWithCors(src, onLater);
        else measured.set(src, own);
      }
      luminance = measured.get(src) ?? undefined;
    } else if (element instanceof HTMLVideoElement) {
      // A video is measured from the frame it shows when it is ready (its first frame, or the poster while none is).
      if (element.readyState < 2) continue;
      luminance = drawnLuminance(element);
    } else {
      luminance = colourLuminance(element.style.backgroundColor);
    }
    if (luminance === undefined) continue;
    sum += luminance * weight;
    weights += weight;
  }
  return weights === 0 ? undefined : sum / weights;
}

/**
 * The tone of the pictures and videos an engine draws inside `root`: measured when one loads, when the layer changes
 * (a slideshow's next picture, a mosaic tile) and when a crossfade's target changes. Undefined until one is measured.
 */
export function useSampledTone(root: RefObject<HTMLElement | null>, key: unknown): BackdropTone | undefined {
  const [tone, setTone] = useState<BackdropTone | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` (the engine and its settings) says when the layer is a new one.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const luminance = sampleLuminance(element, measure);
        setTone(luminance === undefined ? undefined : toneOfLuminance(luminance));
      });
    };
    measure();
    element.addEventListener('load', measure, true);
    element.addEventListener('loadeddata', measure, true);
    const observer = new MutationObserver(measure);
    observer.observe(element, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'style'] });
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('load', measure, true);
      element.removeEventListener('loadeddata', measure, true);
      observer.disconnect();
    };
  }, [root, key]);
  return tone;
}

/** Lets an engine that knows its own tone (the day-night scenes, from the phase) say it; it wins over measuring. */
export const DeclareToneContext = createContext<(tone: BackdropTone | undefined) => void>(() => {});

/** Says the engine's tone while it is drawn; called by an engine's Render. */
export function useDeclareTone(tone: BackdropTone | undefined): void {
  const declare = useContext(DeclareToneContext);
  useEffect(() => {
    declare(tone);
    return () => declare(undefined);
  }, [declare, tone]);
}
