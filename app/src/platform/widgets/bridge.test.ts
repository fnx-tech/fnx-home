import { describe, expect, it } from 'vitest';
import { languageMessage, readReply, settingsMessage, sizeMessage, themeMessage } from './bridge';
import { readHostMessage } from './shape';
import { FRAME_MESSAGE, SETTINGS_LIMIT_BYTES } from './types';

const frame = {};
const other = {};

describe('readReply', () => {
  it('reads ready and save from the frame own window', () => {
    expect(readReply({ source: frame, data: { type: FRAME_MESSAGE.ready } }, frame)).toEqual({ kind: 'ready' });
    expect(readReply({ source: frame, data: { type: FRAME_MESSAGE.save, settings: { a: 1 } } }, frame)).toEqual({
      kind: 'save',
      settings: { a: 1 },
    });
  });

  it('ignores a message from another window, though both report origin null', () => {
    const event = { source: other, origin: 'null', data: { type: FRAME_MESSAGE.ready } };
    expect(readReply(event, frame)).toBeNull();
    expect(readReply({ source: null, data: { type: FRAME_MESSAGE.ready } }, null)).toBeNull();
  });

  it('ignores any other kind and any extra field', () => {
    expect(readReply({ source: frame, data: { type: 'fnx:size', w: 9 } }, frame)).toBeNull();
    expect(readReply({ source: frame, data: { type: FRAME_MESSAGE.ready, extra: 1 } }, frame)).toBeNull();
    expect(readReply({ source: frame, data: 'fnx:ready' }, frame)).toBeNull();
  });

  it('refuses settings over the limit', () => {
    const settings = { text: 'x'.repeat(SETTINGS_LIMIT_BYTES) };
    expect(readReply({ source: frame, data: { type: FRAME_MESSAGE.save, settings } }, frame)).toEqual({ kind: 'tooLarge' });
  });
});

describe('the messages sent to a frame', () => {
  it('pass the host message check', () => {
    const list = [settingsMessage({ a: 1 }), sizeMessage(3, 2), languageMessage('ar'), themeMessage('dark', { '--fnx-radius': '12px' })];
    for (const message of list) expect(readHostMessage(message)).toEqual(message);
  });

  it('sends the size as WxH and a language other than Arabic as English', () => {
    expect(sizeMessage(2, 1)).toEqual({ type: FRAME_MESSAGE.size, size: '2x1', w: 2, h: 1 });
    expect(languageMessage('ar')).toEqual({ type: FRAME_MESSAGE.language, code: 'ar', direction: 'rtl' });
    expect(languageMessage('fr')).toEqual({ type: FRAME_MESSAGE.language, code: 'en', direction: 'ltr' });
  });
});
