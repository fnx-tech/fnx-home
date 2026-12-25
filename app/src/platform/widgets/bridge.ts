// The homepage's side of the frame's messages: what to send when the widget says it is ready, and how to read what it sends back.
import { isFromWindow, isWithinSettingsLimit, readWidgetMessage } from './shape';
import { FRAME_MESSAGE, type LanguageMessage, type SettingsMessage, type SizeMessage, type ThemeMessage } from './types';

/** How long a frame may take to send `fnx:ready` before the card shows it as failed. */
export const READY_TIMEOUT_MS = 10_000;

/** What a frame's message means to the card: the widget is ready, saved settings to keep, or settings over the limit. */
export type Reply = { kind: 'ready' } | { kind: 'save'; settings: Record<string, unknown> } | { kind: 'tooLarge' };

/**
 * The meaning of a message event, or null when it is not for this card. Only the frame's own window counts: a sealed frame's
 * origin is the text "null" for every frame, so `event.origin` says nothing.
 */
export function readReply(event: { source: unknown; data: unknown }, frameWindow: unknown): Reply | null {
  if (!isFromWindow(event.source, frameWindow)) return null;
  const message = readWidgetMessage(event.data);
  if (!message) return null;
  if (message.type === FRAME_MESSAGE.ready) return { kind: 'ready' };
  return isWithinSettingsLimit(message.settings) ? { kind: 'save', settings: message.settings } : { kind: 'tooLarge' };
}

export function sizeMessage(w: number, h: number): SizeMessage {
  return { type: FRAME_MESSAGE.size, size: `${w}x${h}`, w, h };
}

/** The frame knows English and Arabic only; any other page language is sent as English. */
export function languageMessage(language: string): LanguageMessage {
  return language === 'ar'
    ? { type: FRAME_MESSAGE.language, code: 'ar', direction: 'rtl' }
    : { type: FRAME_MESSAGE.language, code: 'en', direction: 'ltr' };
}

export function themeMessage(mode: ThemeMessage['mode'], variables: Record<string, string>): ThemeMessage {
  return { type: FRAME_MESSAGE.theme, mode, variables };
}

export function settingsMessage(settings: Record<string, unknown>): SettingsMessage {
  return { type: FRAME_MESSAGE.settings, settings };
}
