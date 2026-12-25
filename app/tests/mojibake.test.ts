import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// vitest runs from app/
const root = process.cwd();

// Written as escapes so this file does not hold the sequences it looks for.
const PATTERNS: [string, RegExp][] = [
  ['UTF-8 two-byte sequence read as Latin-1', /\u00c3[\u0080-\u00bf]/],
  ['smart quote, dash or ellipsis read as Latin-1', /\u00e2\u20ac[\u0080-\u00bf\u2122]/],
  ['mangled Arabic run', /\u00d8[\u0080-\u00bf]\u00d8/],
  ['mangled Arabic run', /\u00d9[\u0080-\u00bf]\u00d9/],
  ['replacement character', /\ufffd/],
];

const SCANNED = /\.(json|html|md|css|js|ts|tsx)$/;
const SKIPPED = new Set(['node_modules', 'dist', '.git']);

function filesUnder(folder: string): string[] {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : filesUnder(full);
    return SCANNED.test(entry.name) ? [full] : [];
  });
}

/** Every file with bytes that are not UTF-8, a byte-order mark, or a line holding a garbled-text pattern, as text. */
function mojibakeProblems(files: string[], read: (file: string) => Buffer = (file) => fs.readFileSync(file)): string[] {
  const problems: string[] = [];
  for (const file of files) {
    const bytes = read(file);
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) problems.push(`${file}: starts with a byte-order mark`);
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      problems.push(`${file}: is not valid UTF-8`);
      continue;
    }
    text.split(/\r?\n/).forEach((line, index) => {
      for (const [name, pattern] of PATTERNS) if (pattern.test(line)) problems.push(`${file}:${index + 1}: ${name}`);
    });
  }
  return problems;
}

describe('no garbled text in the app words, the learn pages or the docs', () => {
  it('finds none in the real files', () => {
    const folders = [path.resolve(root, 'src'), path.resolve(root, 'learn'), path.resolve(root, '..', 'docs')];
    const files = folders
      .flatMap(filesUnder)
      .filter((file) => file.includes(`${path.sep}words${path.sep}`) || !file.startsWith(path.resolve(root, 'src')));
    expect(files.length).toBeGreaterThan(0);
    expect(mojibakeProblems(files)).toEqual([]);
  });

  it.each([
    ['a Latin-1 reading of an accented letter', Buffer.from('caf\u00c3\u00a9', 'utf8')],
    ['a Latin-1 reading of a smart quote', Buffer.from('it\u00e2\u20ac\u2122s', 'utf8')],
    ['a mangled Arabic run', Buffer.from('\u00d8\u00a7\u00d8\u00b1', 'utf8')],
    ['a replacement character', Buffer.from('a\ufffdb', 'utf8')],
    ['a byte that is not UTF-8', Buffer.from([0x61, 0xff, 0x62])],
    ['a byte-order mark', Buffer.from([0xef, 0xbb, 0xbf, 0x61])],
  ])('fails on %s', (_name, bytes) => {
    expect(mojibakeProblems(['x.json'], () => bytes)).not.toEqual([]);
  });

  it('accepts clean Arabic and English', () => {
    expect(mojibakeProblems(['x.json'], () => Buffer.from('{"a":"\u0645\u0631\u062d\u0628\u0627","b":"caf\u00e9"}', 'utf8'))).toEqual([]);
  });
});
