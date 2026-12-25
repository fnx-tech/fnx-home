import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { languageMessage, READY_TIMEOUT_MS, readReply, settingsMessage, sizeMessage } from '../../platform/widgets/bridge';
import type { HostMessage } from '../../platform/widgets/types';
import { readPageTheme } from './pageTheme';

/** `navigated`: the frame loaded a second time, which only a widget moving its own frame to another address can cause. */
export type FrameStatus = 'waiting' | 'ready' | 'failed' | 'navigated';

interface FrameBridgeInput {
  w: number;
  h: number;
  language: string;
  settings: Record<string, unknown>;
  /** Keeps what the widget saved; the platform writes it (FT-T1). */
  onSave: (settings: Record<string, unknown>) => void;
}

/** The least time between two writes of a widget's settings. */
export const SAVE_INTERVAL_MS = 1000;

/** Writes the newest pushed settings at most once per `SAVE_INTERVAL_MS`; `flush` writes the waiting ones now. */
function makeSaveWriter(write: (settings: Record<string, unknown>) => void) {
  let waiting: Record<string, unknown> | null = null;
  let lastWrite = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!waiting) return;
    const next = waiting;
    waiting = null;
    lastWrite = Date.now();
    write(next);
  };
  const push = (settings: Record<string, unknown>) => {
    waiting = settings;
    const due = lastWrite + SAVE_INTERVAL_MS - Date.now();
    if (due <= 0) flush();
    else if (timer === undefined) timer = setTimeout(flush, due);
  };
  return { push, flush };
}

/** A sealed frame has no address to name, so the target is any. */
function post(frame: HTMLIFrameElement, message: HostMessage) {
  frame.contentWindow?.postMessage(message, '*');
}

/**
 * The page's side of one frame's messages. The frame's own window is the only sender that counts. The widget gets its settings
 * when it says it is ready, then the size, language and theme, and again whenever one of them changes. A frame that has not
 * said ready within the time limit is `failed`; the time starts when the frame has loaded, so a frame the browser has not loaded
 * yet (`loading="lazy"` and off screen) is not failed. A second load of the frame is `navigated`.
 * A frame's saves are written at most once per `SAVE_INTERVAL_MS`: the first at once, later ones as the newest one when the
 * interval ends, and the newest one still waiting is written when the card goes or the page is hidden. Each loaded document
 * is answered once with its `ready`.
 */
export function useFrameBridge({ w, h, language, settings, onSave }: FrameBridgeInput): {
  status: FrameStatus;
  tooLarge: boolean;
  /** The iframe's `ref`. */
  frameRef: (element: HTMLIFrameElement | null) => void;
} {
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  const [loads, setLoads] = useState(0);
  // `documents` counts loads; `answered` is the count at which a ready was answered, so a document is answered once.
  const documents = useRef(0);
  const answered = useRef(-1);
  const save = useRef(onSave);
  const [writer] = useState(() => makeSaveWriter((settings) => save.current(settings)));
  useEffect(() => {
    save.current = onSave;
  }, [onSave]);
  // Before the browser can run the frame's first load, so that load is counted.
  useLayoutEffect(() => {
    if (!frame) return;
    const counted = () => {
      documents.current += 1;
      setLoads((count) => count + 1);
    };
    frame.addEventListener('load', counted);
    return () => frame.removeEventListener('load', counted);
  }, [frame]);
  const [readies, setReadies] = useState(0);
  const [failed, setFailed] = useState(false);
  const [tooLarge, setTooLarge] = useState(false);
  const ready = readies > 0;

  useEffect(() => {
    if (!frame) return;
    const hear = (event: MessageEvent) => {
      const reply = readReply(event, frame.contentWindow);
      if (!reply) return;
      if (reply.kind === 'ready') {
        if (answered.current === documents.current) return;
        answered.current = documents.current;
        post(frame, settingsMessage(settings));
        setReadies((count) => count + 1);
      } else if (reply.kind === 'save') {
        setTooLarge(false);
        writer.push(reply.settings);
      } else {
        setTooLarge(true);
      }
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [frame, settings, writer]);

  useEffect(() => {
    if (!frame) return;
    const leave = () => {
      if (document.visibilityState === 'hidden') writer.flush();
    };
    document.addEventListener('visibilitychange', leave);
    window.addEventListener('pagehide', writer.flush);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      window.removeEventListener('pagehide', writer.flush);
      writer.flush();
    };
  }, [frame, writer]);

  useEffect(() => {
    if (!frame || ready || loads === 0) return;
    const timer = setTimeout(() => setFailed(true), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [frame, ready, loads]);

  useEffect(() => {
    if (frame && readies > 0) post(frame, sizeMessage(w, h));
  }, [frame, readies, w, h]);

  useEffect(() => {
    if (frame && readies > 0) post(frame, languageMessage(language));
  }, [frame, readies, language]);

  useEffect(() => {
    if (!frame || !ready) return;
    post(frame, readPageTheme());
    const watch = new MutationObserver(() => post(frame, readPageTheme()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => watch.disconnect();
  }, [frame, ready]);

  const status: FrameStatus = loads > 1 ? 'navigated' : ready ? 'ready' : failed ? 'failed' : 'waiting';
  return { status, tooLarge, frameRef: setFrame };
}
