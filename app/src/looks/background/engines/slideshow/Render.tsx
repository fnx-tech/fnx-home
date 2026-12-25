import { useEffect, useRef, useState } from 'react';
import { useFolderImages } from '../../../../platform/store/useFolderImages';
import type { BackgroundRenderProps } from '../../backgroundEngine';
import { createPlayer } from './slideshowPlayer';
import { INTERVAL_MS, SLIDESHOW_DEFAULTS, type SlideshowValue } from './slideshowValue';
import { usePageVisible } from './usePageVisible';

const FADE_MS = 1500;
/** The pan and zoom stops after this long, however slow the interval. */
const PAN_MAX_MS = 300_000;

/** Two slots take turns: the shown picture fades out while the next one, already loaded, fades in. */
interface Slots {
  urls: [string | undefined, string | undefined];
  /** Bumped when a slot gets a new picture, so its image starts fresh. */
  seq: [number, number];
  active: 0 | 1;
}

const EMPTY: Slots = { urls: [undefined, undefined], seq: [0, 0], active: 0 };

function place(slots: Slots, url: string): Slots {
  if (slots.urls[slots.active] === url) return slots;
  const next = slots.active === 0 ? 1 : 0;
  const urls: Slots['urls'] = [...slots.urls];
  const seq: Slots['seq'] = [...slots.seq];
  urls[next] = url;
  seq[next] += 1;
  return { urls, seq, active: next };
}

function newRun(count: number, order: SlideshowValue['order']) {
  return { player: createPlayer(count, order), lastSlot: undefined as number | undefined };
}

interface SlideProps {
  url: string;
  seq: number;
  active: boolean;
  pan: boolean;
  panMs: number;
  reducedMotion: boolean;
}

function Slide({ url, seq, active, pan, panMs, reducedMotion }: SlideProps) {
  const [moving, setMoving] = useState(false);
  // A new picture is mounted hidden and fades in on the next frame; with reduced motion it is simply there.
  const [shown, setShown] = useState(reducedMotion);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const panning = pan && !reducedMotion;
  useEffect(() => {
    if (active && panning) {
      const frame = requestAnimationFrame(() => setMoving(true));
      return () => cancelAnimationFrame(frame);
    }
    // The picture leaves first, then goes back to rest unseen.
    const timer = setTimeout(() => setMoving(false), FADE_MS + 100);
    return () => clearTimeout(timer);
  }, [active, panning]);
  const sign = seq % 2 === 0 ? -1 : 1;
  return (
    <img
      alt=""
      src={url}
      className="absolute inset-0 size-full object-cover"
      style={{
        opacity: active && shown ? 1 : 0,
        transition: reducedMotion ? 'none' : `opacity ${FADE_MS}ms ease-in-out${moving ? `, transform ${panMs}ms linear` : ''}`,
        transform: moving ? `scale(1.12) translate(${sign * 2}%, ${sign * 1.5}%)` : 'none',
      }}
    />
  );
}

/** The folder's pictures one after another, crossfading; the next one is loaded before it is needed, and nothing runs while the tab is hidden. */
export function SlideshowRender({ value: saved, reducedMotion }: BackgroundRenderProps<SlideshowValue>) {
  const value = { ...SLIDESHOW_DEFAULTS, ...saved };
  const { urls } = useFolderImages(value.folder?.id);
  const visible = usePageVisible();
  const [slots, setSlots] = useState<Slots>(EMPTY);
  const intervalMs = INTERVAL_MS[value.interval];
  const loading = useRef(new Map<string, Promise<void>>());
  const listed = useRef(urls);

  // A new order, folder or picture list starts a new deal.
  const [run, setRun] = useState(() => newRun(urls.length, value.order));
  const [dealt, setDealt] = useState({ urls, order: value.order });
  if (dealt.urls !== urls || dealt.order !== value.order) {
    setDealt({ urls, order: value.order });
    setRun(newRun(urls.length, value.order));
  }

  useEffect(() => {
    // The decoded pictures of the former list are let go.
    if (listed.current !== urls) {
      listed.current = urls;
      loading.current.clear();
    }
    if (urls.length === 0) {
      setSlots(EMPTY);
      loading.current.clear();
      return;
    }
    if (!visible) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const ready = (url: string) => {
      let pending = loading.current.get(url);
      if (!pending) {
        const image = new Image();
        image.src = url;
        pending = image.decode().catch(() => undefined);
        loading.current.set(url, pending);
      }
      return pending;
    };
    const show = async () => {
      const slot = Math.floor(Date.now() / intervalMs);
      if (slot === run.lastSlot) return;
      const url = urls[run.player.pick(slot)];
      if (!url) return;
      await ready(url);
      if (cancelled) return;
      run.lastSlot = slot;
      setSlots((current) => place(current, url));
      const upcoming = urls[run.player.peek(slot + 1)];
      if (upcoming) void ready(upcoming);
    };
    const schedule = () => {
      timer = setTimeout(
        async () => {
          await show();
          if (!cancelled) schedule();
        },
        intervalMs - (Date.now() % intervalMs),
      );
    };

    void show();
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [urls, visible, intervalMs, run]);

  const panMs = Math.min(intervalMs, PAN_MAX_MS) + FADE_MS;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[-1] overflow-hidden">
      {([0, 1] as const).map((slot) => {
        const url = slots.urls[slot];
        return url ? (
          <Slide
            key={`${slot}-${slots.seq[slot]}`}
            url={url}
            seq={slots.seq[slot]}
            active={slots.active === slot}
            pan={value.pan}
            panMs={panMs}
            reducedMotion={reducedMotion}
          />
        ) : null;
      })}
    </div>
  );
}
