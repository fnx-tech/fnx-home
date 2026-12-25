/** What the browser tells about itself (plan C4): worked out on the device, sent nowhere. */
export interface BrowserEnvironment {
  userAgent: string;
  language: string;
  screenWidth: number;
  screenHeight: number;
  pixelRatio: number;
  timeZone: string;
}

export interface BrowserFacts {
  /** For example "Chrome 131", or "" when the user agent is not one we know. */
  browser: string;
  /** For example "Windows", "Android 14", "macOS". */
  system: string;
  /** For example "1920 × 1080". */
  screen: string;
  language: string;
  timeZone: string;
}

/** The browsers we name, most specific first: a Chromium browser's user agent also says Chrome and Safari. */
const BROWSERS: readonly [name: string, pattern: RegExp][] = [
  ['Edge', /\bEdgA?\/(\d+)/],
  ['Opera', /\bOPR\/(\d+)/],
  ['Samsung Internet', /\bSamsungBrowser\/(\d+)/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /\b(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /\bVersion\/(\d+)[\s\S]*\bSafari\//],
];

function browserOf(userAgent: string): string {
  for (const [name, pattern] of BROWSERS) {
    const match = pattern.exec(userAgent);
    if (match) return `${name} ${match[1]}`;
  }
  return '';
}

function systemOf(userAgent: string): string {
  const android = /Android (\d+)/.exec(userAgent);
  if (android) return `Android ${android[1]}`;
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    const ios = /OS (\d+)[_\d]* like Mac OS X/.exec(userAgent);
    return ios ? `iOS ${ios[1]}` : 'iOS';
  }
  if (/Windows/.test(userAgent)) return 'Windows';
  if (/Mac OS X|Macintosh/.test(userAgent)) return 'macOS';
  if (/CrOS/.test(userAgent)) return 'ChromeOS';
  if (/Linux/.test(userAgent)) return 'Linux';
  return '';
}

/** The facts for an environment; plain, so a test passes its own. */
export function browserFactsOf(env: BrowserEnvironment): BrowserFacts {
  const ratio = env.pixelRatio > 1 ? ` @${Math.round(env.pixelRatio * 100) / 100}x` : '';
  return {
    browser: browserOf(env.userAgent),
    system: systemOf(env.userAgent),
    screen: env.screenWidth > 0 && env.screenHeight > 0 ? `${env.screenWidth} × ${env.screenHeight}${ratio}` : '',
    language: env.language,
    timeZone: env.timeZone,
  };
}

/**
 * The facts of this browser, read now. The size comes from the library's device reading (`useDeviceCapabilities`), which is
 * the window's size and is 0 until the first measure; then the screen fact is empty and the card leaves the row out.
 */
export function readBrowserFacts(size: { width: number; height: number }): BrowserFacts {
  return browserFactsOf({
    userAgent: navigator.userAgent,
    language: navigator.language,
    screenWidth: size.width,
    screenHeight: size.height,
    pixelRatio: window.devicePixelRatio,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}
