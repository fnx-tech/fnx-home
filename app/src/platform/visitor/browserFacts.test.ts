import { describe, expect, it } from 'vitest';
import { type BrowserEnvironment, browserFactsOf, readBrowserFacts } from './browserFacts';

const base: BrowserEnvironment = {
  userAgent: '',
  language: 'en-US',
  screenWidth: 1920,
  screenHeight: 1080,
  pixelRatio: 1,
  timeZone: 'Asia/Baghdad',
};

const facts = (userAgent: string, extra: Partial<BrowserEnvironment> = {}) => browserFactsOf({ ...base, userAgent, ...extra });

describe('browser facts worked out on the device', () => {
  it.each([
    [
      'Chrome on Windows',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Chrome 131',
      'Windows',
    ],
    [
      'Edge on Windows',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      'Edge 131',
      'Windows',
    ],
    ['Firefox on Linux', 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox 133', 'Linux'],
    [
      'Safari on a Mac',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      'Safari 18',
      'macOS',
    ],
    [
      'Safari on an iPhone',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      'Safari 18',
      'iOS 18',
    ],
    [
      'Chrome on Android',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      'Chrome 131',
      'Android 14',
    ],
    [
      'Samsung Internet',
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      'Samsung Internet 26',
      'Android 14',
    ],
  ])('%s', (_name, userAgent, browser, system) => {
    expect(facts(userAgent)).toMatchObject({ browser, system });
  });

  it('gives empty words for a user agent it does not know', () => {
    expect(facts('SomeBot/1.0')).toMatchObject({ browser: '', system: '' });
  });

  it('writes the screen with its pixel ratio when it is above 1', () => {
    expect(facts('', { pixelRatio: 1 }).screen).toBe('1920 × 1080');
    expect(facts('', { pixelRatio: 2 }).screen).toBe('1920 × 1080 @2x');
    expect(facts('', { pixelRatio: 1.25 }).screen).toBe('1920 × 1080 @1.25x');
  });

  it('leaves the screen empty until the size is measured', () => {
    expect(readBrowserFacts({ width: 0, height: 0 }).screen).toBe('');
  });

  it('passes the language and time zone through', () => {
    expect(facts('', { language: 'ar-IQ', timeZone: 'Asia/Baghdad' })).toMatchObject({ language: 'ar-IQ', timeZone: 'Asia/Baghdad' });
  });

  it('reads this browser without throwing', () => {
    const read = readBrowserFacts({ width: 1280, height: 720 });
    expect(read.screen).toContain('1280 × 720');
    expect(read.timeZone.length).toBeGreaterThan(0);
  });
});
