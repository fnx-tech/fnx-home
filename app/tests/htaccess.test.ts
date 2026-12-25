// The homepage's own .htaccess (public/.htaccess, copied into dist by the build): no folder listings, the upload list hidden, the page rewrite kept,
// the security headers, and a store widget's frame document allowed by the page policy. server/.htaccess is the API folder's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFrameDocument, makeNonce } from '../src/platform/widgets/frameDocument';

const htaccess = readFileSync(join(import.meta.dirname, '..', 'public', '.htaccess'), 'utf8');
const serverHtaccess = readFileSync(join(import.meta.dirname, '..', '..', 'server', '.htaccess'), 'utf8');

function header(name: string): string {
  const match = htaccess.match(new RegExp(`^\\s*Header always set ${name} "(.*)"$`, 'm'));
  if (!match?.[1]) throw new Error(`no ${name} line`);
  return match[1];
}

/** The directive's sources, as the policy text lists them. */
function directive(policy: string, name: string): string[] {
  const found = policy
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find((part) => part[0] === name);
  return found ? found.slice(1) : [];
}

describe('homepage .htaccess', () => {
  it('lists no folders', () => {
    expect(htaccess).toMatch(/^Options -Indexes$/m);
  });

  it('denies .fnx-upload.json', () => {
    const block = htaccess.match(/<FilesMatch "\^\\\.fnx-upload\\\.json\$">([\s\S]*?)<\/FilesMatch>/)?.[1] ?? '';
    expect(block).toContain('Require all denied');
  });

  it('refuses dotfiles with a rewrite before every other rewrite, so Apache prints no file path, and keeps the Require rules', () => {
    const refusal = htaccess.indexOf('RewriteRule (^|/)\\.(?!well-known/) - [F,L]');
    expect(refusal).toBeGreaterThan(-1);
    expect(refusal).toBeGreaterThan(htaccess.indexOf('RewriteEngine On'));
    for (const other of htaccess.matchAll(/^RewriteRule (?!\(\^\|\/\)).*$/gm)) expect(other.index).toBeGreaterThan(refusal);
    expect(htaccess).toMatch(/<FilesMatch "\^\\\.">\s*Require all denied/);
  });

  it('asks for the files that keep their name each time, and keeps the hashed ones for good', () => {
    const fixed = htaccess.match(/<FilesMatch "\^\((.*?)\)\$">\s*Header set Cache-Control "no-cache"/)?.[1]?.split('|');
    expect(fixed).toEqual(['sw\\.js', 'first-paint\\.js', 'manifest\\.webmanifest']);
    expect(htaccess).toMatch(/<If "%\{REQUEST_URI\} =~ m#\^\/assets\/#">\s*Header set Cache-Control "public, max-age=31536000, immutable"/);
  });

  it('sends no-transform with HTML pages only, and with the not-found page', () => {
    const block = htaccess.match(/<FilesMatch "\\\.html\$">([\s\S]*?)<\/FilesMatch>/)?.[1] ?? '';
    expect(block).toContain('Header always merge Cache-Control "no-transform"');
    expect(block).toContain('Header always merge Cache-Control "no-cache"');
    const page = readFileSync(join(import.meta.dirname, '..', 'public', 'not-found.php'), 'utf8');
    expect(page).toContain("header('Cache-Control: no-store, no-transform');");
  });

  it("serves each page's own copy of index.html for about, extension and make-home", () => {
    expect(htaccess).toContain('RewriteEngine On');
    expect(htaccess).toContain('RewriteBase /');
    expect(htaccess).toContain('RewriteRule ^(about|extension|make-home)/?$ $1/index.html [L]');
  });

  it('answers /about itself, with no redirect to /about/', () => {
    expect(htaccess).toMatch(/^DirectorySlash Off$/m);
    expect(htaccess).toContain('RewriteRule ^(learn/[^/.]+)$ /$1/ [R=301,L]');
  });

  it('does not rewrite /widgets/ or /api/', () => {
    const rule = htaccess.match(/^RewriteRule \^\((.*)\)\/\?\$ \$1\/index\.html \[L\]$/m)?.[1] ?? '';
    expect(rule.split('|')).not.toContain('widgets');
    expect(rule.split('|')).not.toContain('api');
  });
});

describe('an unknown address', () => {
  const lines = htaccess.split('\n');
  const rule = lines.indexOf('RewriteRule ^ not-found.php [L]');
  const conditions: string[] = [];
  for (let i = rule - 1; lines[i]?.startsWith('RewriteCond '); i--) conditions.push(lines[i] as string);

  it("answers 404 with the app's own page", () => {
    expect(rule).toBeGreaterThan(-1);
    const page = readFileSync(join(import.meta.dirname, '..', 'public', 'not-found.php'), 'utf8');
    expect(page).toContain('http_response_code(404);');
    expect(page).toContain("readfile(__DIR__ . '/index.html');");
  });

  it("leaves the host's own error page request alone, or a missing script would get the page through it", () => {
    expect(conditions).toContain('RewriteCond %{ENV:REDIRECT_STATUS} ^$');
  });

  it('never replaces a file or folder that exists', () => {
    expect(conditions).toContain('RewriteCond %{REQUEST_FILENAME} !-f');
    expect(conditions).toContain('RewriteCond %{REQUEST_FILENAME} !-d');
  });

  it('leaves /api/ and /widgets/ their plain answers', () => {
    expect(conditions).toContain('RewriteCond %{REQUEST_URI} !^/(widgets|api|assets)/');
  });

  it('never answers a missing script, style, picture or asset with the page', () => {
    const files =
      conditions
        .map((line) => line.match(/ !\\\.\(([^)]*)\)\$ \[NC\]$/)?.[1])
        .find(Boolean)
        ?.split('|') ?? [];
    for (const extension of ['js', 'css', 'png', 'svg', 'webmanifest']) expect(files).toContain(extension);
  });
});

describe('one address and no folder paths', () => {
  it("sends www and a visitor's http to https://fnx.tools, read from Cloudflare's header so it cannot loop", () => {
    expect(htaccess).toContain(
      'RewriteCond %{HTTP:CF-Visitor} "scheme\\W+http\\W" [OR]\nRewriteCond %{HTTP_HOST} ^www\\. [NC]\nRewriteRule ^ https://fnx.tools%{REQUEST_URI} [R=301,L]',
    );
    const scheme = /scheme\W+http\W/;
    expect(scheme.test('{"scheme":"http"}')).toBe(true);
    expect(scheme.test('{"scheme":"https"}')).toBe(false);
  });

  it("answers a folder with no page as not found, never with Apache's 403 that prints the path", () => {
    expect(htaccess).toContain('RewriteRule ^(widgets|api|assets)(/|$) - [R=404,L]');
    expect(htaccess.match(/^RewriteCond %\{REQUEST_FILENAME\} -d$/gm)).toHaveLength(2);
  });

  it("answers the host's own 403 page request with a bare 403 that prints no path", () => {
    const lines = htaccess.split('\n');
    const at = lines.indexOf('RewriteCond %{ENV:REDIRECT_STATUS} ^403$');
    expect(at).toBeGreaterThan(-1);
    expect(lines[at + 1]).toBe('RewriteRule ^ forbidden.php [L]');
    const page = readFileSync(join(import.meta.dirname, '..', 'public', 'forbidden.php'), 'utf8');
    expect(page).toContain('http_response_code(403);');
    expect(page).not.toMatch(/__DIR__|__FILE__|SCRIPT_FILENAME|DOCUMENT_ROOT/);
  });
});

describe('homepage security headers', () => {
  it('sits inside mod_headers', () => {
    const block = htaccess.match(/<IfModule mod_headers\.c>([\s\S]*?)<\/IfModule>/)?.[1] ?? '';
    for (const name of [
      'Content-Security-Policy',
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
    ]) {
      expect(block).toContain(`Header always set ${name} `);
    }
  });

  it('refuses framing and sniffing, and sends a referrer policy', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff');
    expect(header('X-Frame-Options')).toBe('DENY');
    expect(directive(header('Content-Security-Policy'), 'frame-ancestors')).toEqual(["'none'"]);
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it('keeps location for the weather and denies the camera and microphone', () => {
    const policy = header('Permissions-Policy');
    expect(policy).toContain('geolocation=(self)');
    expect(policy).toContain('camera=()');
    expect(policy).toContain('microphone=()');
  });

  it('names no feature that browsers no longer know', () => {
    const names = header('Permissions-Policy')
      .split(',')
      .map((part) => part.trim().split('=')[0]);
    expect(names).not.toContain('bluetooth');
    expect(names).not.toContain('interest-cohort');
  });

  it('holds HSTS for one year, this host only', () => {
    expect(header('Strict-Transport-Security')).toBe('max-age=31536000');
  });

  it('keeps the page policy and the frame rule off /widgets/ and /api/', () => {
    const block = htaccess.match(/<If "([^"]*)">([\s\S]*?)<\/If>/);
    expect(block?.[1]).toContain('widgets|api');
    expect(block?.[2]).toContain('Content-Security-Policy');
    expect(block?.[2]).toContain('X-Frame-Options');
    const outside = htaccess.replace(block?.[0] ?? '', '');
    expect(outside).not.toContain('Content-Security-Policy');
    expect(outside).not.toContain('X-Frame-Options');
  });

  it('allows nothing outside the page by default and no plugins', () => {
    const policy = header('Content-Security-Policy');
    expect(directive(policy, 'default-src')).toEqual(["'none'"]);
    expect(directive(policy, 'object-src')).toEqual(["'none'"]);
    expect(directive(policy, 'script-src')).not.toContain('https:');
  });

  it('allows a store widget frame document: its inline scripts, its declared addresses, its frame', () => {
    const policy = header('Content-Security-Policy');
    const page = buildFrameDocument({
      code: 'document.getElementById("root").textContent = "x";',
      outside: [{ address: 'https://api.example.com/v1', reason: { en: 'r', ar: 'ر' }, when: 'w' }],
      nonce: makeNonce(),
    });
    // the frame is an iframe with srcdoc, which inherits the page's policy
    expect(page).toContain('<script nonce=');
    expect(directive(policy, 'script-src')).toContain("'unsafe-inline'");
    expect(directive(policy, 'script-src')).not.toContain("'strict-dynamic'");
    expect(directive(policy, 'connect-src')).toContain('https:');
    expect(directive(policy, 'img-src')).toContain('https:');
    expect(directive(policy, 'font-src')).toContain('https:');
    expect(directive(policy, 'media-src')).toContain('https:');
    expect(directive(policy, 'style-src')).toContain("'unsafe-inline'");
  });

  it('allows the embed card frames, background pictures and video, and data and blob pictures', () => {
    const policy = header('Content-Security-Policy');
    expect(directive(policy, 'frame-src')).toEqual(['https:']);
    expect(directive(policy, 'img-src')).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:', 'https:']));
    expect(directive(policy, 'media-src')).toEqual(expect.arrayContaining(["'self'", 'blob:', 'https:']));
    expect(directive(policy, 'worker-src')).toContain("'self'");
  });
});

describe('server .htaccess', () => {
  it('sends nosniff, and leaves Cache-Control to PHP so only one goes out', () => {
    expect(serverHtaccess).toContain('Header always set X-Content-Type-Options "nosniff"');
    expect(serverHtaccess).not.toMatch(/^\s*Header[^\n]*Cache-Control/m);
  });

  it('never serves config.php, schema.sql, lib/ or tests/', () => {
    expect(serverHtaccess).toContain('RewriteRule ^(lib|tests|data)(/|$) - [F,L]');
    expect(serverHtaccess).toMatch(/RewriteRule \(\^\|\/\)\(config\|config\\\.sample\)\\\.php\$ - \[F,L\]/);
    expect(serverHtaccess).toContain('\\.(sql|sample\\.php|md|json|part)$ - [F,L]');
    expect(serverHtaccess).toMatch(/<FilesMatch "[^"]*config[^"]*schema\\\.sql[^"]*">\s*Require all denied/);
  });
});
