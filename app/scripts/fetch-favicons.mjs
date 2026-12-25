// Downloads each built-in site's icon ONCE into app/public/favicons/<domain>.<ext>, so the page ships them
// from our own site (C10, FT-N1). Run by hand: `node scripts/fetch-favicons.mjs` from app/. Not part of the build.
// Order per domain: /favicon.ico, then /apple-touch-icon.png, then the icon the page's head names.
// Writes SOURCES.md (where each came from) and index.json (domain to file name) beside the icons.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'favicons');

// The hosts of the favorites strips' built-in sites, then the search engines (Task 8d).
const DOMAINS = [
  'chatgpt.com',
  'gemini.google.com',
  'claude.ai',
  'www.perplexity.ai',
  'copilot.microsoft.com',
  'chat.deepseek.com',
  'grok.com',
  'chat.mistral.ai',
  'web.whatsapp.com',
  'web.telegram.org',
  'instagram.com',
  'facebook.com',
  'youtube.com',
  'x.com',
  'tiktok.com',
  'snapchat.com',
  'linkedin.com',
  'discord.com',
  'classroom.google.com',
  'scholar.google.com',
  'wikipedia.org',
  'khanacademy.org',
  'coursera.org',
  'edraak.org',
  'researchgate.net',
  'google.com',
  'duckduckgo.com',
  'bing.com',
  'startpage.com',
  'search.brave.com',
];

// Sites that block a script or serve no icon at their own address: where their icon was found by hand. Tried last;
// SOURCES.md says "named by hand" for each.
const ALTERNATES = {
  'gemini.google.com': ['https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png'],
  'chat.deepseek.com': ['https://deepseek.com/favicon.ico'],
  'chat.mistral.ai': ['https://mistral.ai/favicon.ico'],
  'linkedin.com': ['https://www.linkedin.com/favicon.ico'],
  'classroom.google.com': ['https://ssl.gstatic.com/classroom/favicon.png'],
  'search.brave.com': ['https://cdn.search.brave.com/serp/v3/_app/immutable/assets/apple-touch-icon.qCHP7i0S.png'],
};

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MAX_BYTES = 512 * 1024;

/** The file extension of an image's bytes, or null when they are not an image we ship. */
function sniff(bytes) {
  const b = bytes;
  if (b.length < 8) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'ico';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57) return 'webp';
  // No SVG: opened as a page on our address, another site's drawing could run a script.
  return null;
}

/** One request; a network failure or a 429 is tried again twice, three seconds apart. `limit` caps the body (pages are bigger than icons). */
async function get(url, limit = MAX_BYTES) {
  let last = new Error('no answer');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 3000));
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': UA, accept: '*/*' },
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 429) {
        last = new Error('HTTP 429');
        continue;
      }
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { final: true });
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > limit) throw Object.assign(new Error('too large'), { final: true });
      return { bytes, finalUrl: response.url };
    } catch (error) {
      if (error.final) throw error;
      last = error;
    }
  }
  throw last;
}

/** The icon links a page's head names, best first: larger apple-touch icons, then png/svg icons, then any icon. */
function headIcons(html, base) {
  const found = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /\brel\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? '';
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href || !/\bicon\b/.test(rel)) continue;
    const size = Number.parseInt(/\bsizes\s*=\s*["'](\d+)/i.exec(tag)?.[1] ?? '0', 10);
    try {
      found.push({ url: new URL(href, base).href, score: (rel.includes('apple') ? 1000 : 0) + size });
    } catch {}
  }
  return found.sort((a, b) => b.score - a.score).map((item) => item.url);
}

async function fetchIcon(domain) {
  const origin = `https://${domain}`;
  const tried = [`${origin}/favicon.ico`, `${origin}/apple-touch-icon.png`];
  for (const url of tried) {
    try {
      const { bytes, finalUrl } = await get(url);
      const ext = sniff(bytes);
      if (ext) return { bytes, ext, url: finalUrl, how: url.endsWith('.ico') ? '/favicon.ico' : '/apple-touch-icon.png' };
    } catch {}
  }
  try {
    const page = await get(origin, 6 * 1024 * 1024);
    const html = Buffer.from(page.bytes).toString('utf8');
    for (const url of headIcons(html, page.finalUrl)) {
      try {
        const { bytes, finalUrl } = await get(url);
        const ext = sniff(bytes);
        if (ext) return { bytes, ext, url: finalUrl, how: "the page's head" };
      } catch {}
    }
  } catch {}
  for (const url of ALTERNATES[domain] ?? []) {
    try {
      const { bytes, finalUrl } = await get(url);
      const ext = sniff(bytes);
      if (ext) return { bytes, ext, url: finalUrl, how: 'named by hand' };
    } catch {}
  }
  throw new Error('no icon found');
}

await mkdir(OUT, { recursive: true });
// A site that does not answer today keeps the icon it has.
const index = JSON.parse(await readFile(join(OUT, 'index.json'), 'utf8').catch(() => '{}'));
const rows = [];
const failed = [];
for (const domain of DOMAINS) {
  try {
    const icon = await fetchIcon(domain);
    const file = `${domain}.${icon.ext}`;
    await writeFile(join(OUT, file), icon.bytes);
    index[domain] = file;
    rows.push(`| ${domain} | ${file} | ${icon.how} | ${icon.url} | ${icon.bytes.length} |`);
    console.log(`ok   ${domain} -> ${file} (${icon.how}, ${icon.bytes.length} bytes)`);
  } catch (error) {
    failed.push(domain);
    console.log(`FAIL ${domain}: ${error.message}`);
  }
}

const day = new Date().toISOString().slice(0, 10);
await writeFile(join(OUT, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
await writeFile(
  join(OUT, 'SOURCES.md'),
  [
    '# Favicon sources',
    '',
    `Fetched once on ${day} by \`app/scripts/fetch-favicons.mjs\` (C10). Each icon belongs to its site's owner and is shipped only to show that site's link.`,
    'Order tried: `/favicon.ico`, then `/apple-touch-icon.png`, then the icon the page names in its head.',
    '',
    '| Domain | File | Found at | Address | Bytes |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    failed.length ? `Not found: ${failed.join(', ')}.` : 'Every domain was found.',
    '',
  ].join('\n'),
);
console.log(failed.length ? `Not found: ${failed.join(', ')}` : 'All found.');
