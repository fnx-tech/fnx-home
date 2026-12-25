// The page the homepage builds for one sealed frame (its `srcdoc`). The browser rule is the first thing in `<head>`, so it is set
// before any script exists in the page.
import frameLoader from './frame-loader.js?raw';
import type { OutsideAddress } from './types';

export interface FrameDocumentInput {
  /** The widget's kept bytes, already checked against their fingerprint. */
  code: string;
  /** The addresses the widget declared; none declared allows no request at all. */
  outside: readonly OutsideAddress[];
  /** One random key per frame; the two inline scripts carry it and nothing else may run. */
  nonce: string;
  /** The shared React file's text, already checked against its fingerprint; it runs after the frame script and before the widget's code. */
  react?: string;
}

const NONCE = /^[A-Za-z0-9+/_-]{16,}={0,2}$/;

/** A new random key for one frame. */
export function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes));
}

/** A host of letters, digits, dots and hyphens, as the URL parser writes it (an Arabic domain is already in its `xn--` form). */
const PLAIN_HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;

/** The address's origin when it is a plain https address (no wildcard, no host character that could leave a policy value), otherwise null. */
export function plainHttpsOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || /[\s*]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && PLAIN_HOST.test(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}

/** The origins of the declared addresses; an address that is not a secure web address is left out. */
export function allowedOrigins(outside: readonly OutsideAddress[]): string[] {
  const origins = new Set<string>();
  for (const { address } of outside) {
    const origin = plainHttpsOrigin(address);
    if (origin) origins.add(origin);
  }
  return [...origins];
}

/** `<!--` followed anywhere later by `<script` puts the page's tokenizer in the state where the closing `</script>` no longer ends the script. */
const DOUBLE_ESCAPE = /<!--[\s\S]*<script[\s/>]/i;

/**
 * The widget's code as inline script text. `</script` is always written `<\/script`. `<!--` is written `<\!--` only when a later
 * `<script` would make the page's closing tag fail; both writings are the same text inside a string, and `<!--` elsewhere in the code is left as it is.
 */
export function escapeForInlineScript(code: string): string {
  const closed = code.replace(/<\/script/gi, '<\\/script');
  return DOUBLE_ESCAPE.test(closed) ? closed.replace(/<!--/g, '<\\!--') : closed;
}

export function contentSecurityPolicy(outside: readonly OutsideAddress[], nonce: string): string {
  const origins = allowedOrigins(outside);
  const sources = origins.length > 0 ? origins.join(' ') : "'none'";
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `connect-src ${sources}`,
    `img-src ${sources}`,
    `font-src ${sources}`,
    `media-src ${sources}`,
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join('; ');
}

/** The whole page. The widgets draw into `#root`, which exists before any script runs. */
export function buildFrameDocument({ code, outside, nonce, react }: FrameDocumentInput): string {
  if (!NONCE.test(nonce)) throw new Error('The frame needs a random key of at least 16 characters.');
  const policy = contentSecurityPolicy(outside, nonce);
  return [
    '<!doctype html>',
    '<html>',
    '<head>',
    `<meta http-equiv="Content-Security-Policy" content="${policy}">`,
    '<meta charset="utf-8">',
    '<style>html,body{margin:0;padding:0;background:transparent}</style>',
    '</head>',
    '<body>',
    '<div id="root"></div>',
    `<script nonce="${nonce}">${escapeForInlineScript(frameLoader)}\nfnxFrameLoader.start(window);</script>`,
    ...(react === undefined ? [] : [`<script nonce="${nonce}">${escapeForInlineScript(react)}</script>`]),
    `<script nonce="${nonce}">${escapeForInlineScript(code)}</script>`,
    '</body>',
    '</html>',
  ].join('\n');
}
