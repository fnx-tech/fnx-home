import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Owner rule (2026-12-20): the app never invents colour tokens or class names; it uses only what Fenix UI defines.
// The valid names are read from the installed Fenix package, so the guard follows the version the app runs.

const FENIX = join(process.cwd(), 'node_modules/@fenix/ui');
const preset = createRequire(import.meta.url)(join(FENIX, 'preset.cjs')) as {
  theme: { extend: Record<string, Record<string, unknown>> };
};
const group = (name: string): Record<string, unknown> => preset.theme.extend[name] ?? {};

const flatten = (object: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(object).flatMap(([key, value]) => {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const inner = flatten(value as Record<string, unknown>, `${prefix}${key}-`);
      return key === 'DEFAULT' ? [prefix.slice(0, -1), ...inner] : inner;
    }
    return [key === 'DEFAULT' ? prefix.slice(0, -1) : `${prefix}${key}`];
  });

// Colour names Fenix generates (preset `colors`), the only ones a colour-bearing utility may use.
const COLOURS = new Set(flatten(group('colors')));
// Tailwind's colour keywords: they carry no colour of their own.
for (const keyword of ['transparent', 'current', 'inherit']) COLOURS.add(keyword);
const SHADOWS = new Set(Object.keys(group('boxShadow')).map((key) => (key === 'DEFAULT' ? '' : key)));
const FONT_SIZES = new Set(Object.keys(group('fontSize')));
const BORDER_WIDTHS = new Set(Object.keys(group('borderWidth')));
const RING_WIDTHS = new Set(Object.keys(group('ringWidth')));

// Every `--name` Fenix declares or reads: the contract and brand sheets and the preset.
const collectVariables = (dir: string, out: Set<string>) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) collectVariables(path, out);
    else if (entry.endsWith('.css')) for (const match of readFileSync(path, 'utf8').matchAll(/(--[\w-]+)\s*:/g)) out.add(match[1] ?? '');
  }
};
const VARIABLES = new Set<string>();
collectVariables(join(FENIX, 'styles'), VARIABLES);
for (const match of readFileSync(join(FENIX, 'preset.cjs'), 'utf8').matchAll(/(--[\w-]+)/g)) VARIABLES.add(match[1] ?? '');

const NUMBER = /^\d+(\.\d+)?$/;
const FRACTION = /^\d+(\.\d+)?%$/;

// Tailwind's own utilities that share a colour prefix but set no colour. Each rule says which prefix and why.
const BG_KEYWORDS = new Set([
  // bg-size, bg-position, bg-repeat, bg-attachment, bg-clip, bg-origin, bg-blend: layout of the background image.
  'auto',
  'cover',
  'contain',
  'fixed',
  'local',
  'scroll',
  'center',
  'top',
  'bottom',
  'left',
  'right',
  'left-top',
  'left-bottom',
  'right-top',
  'right-bottom',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'repeat',
  'no-repeat',
  'repeat-x',
  'repeat-y',
  'repeat-round',
  'repeat-space',
  'clip-border',
  'clip-padding',
  'clip-content',
  'clip-text',
  'origin-border',
  'origin-padding',
  'origin-content',
  // bg-none removes the image; bg-linear/radial/conic set the gradient direction, the colours come from from-/via-/to-.
  'none',
]);
const BG_PATTERNS = [/^(linear|radial|conic)(-|$)/, /^blend-/, /^gradient-to-/];
const TEXT_KEYWORDS = new Set([
  // text-align, text-wrap, text-overflow: no colour.
  'left',
  'center',
  'right',
  'justify',
  'start',
  'end',
  'wrap',
  'nowrap',
  'balance',
  'pretty',
  'ellipsis',
  'clip',
]);
const BORDER_KEYWORDS = new Set([
  // border-style, border-collapse: no colour.
  'solid',
  'dashed',
  'dotted',
  'double',
  'hidden',
  'none',
  'collapse',
  'separate',
]);
const OUTLINE_KEYWORDS = new Set([
  // outline-style: no colour.
  'none',
  'hidden',
  'solid',
  'dashed',
  'dotted',
  'double',
]);
const DECORATION_KEYWORDS = new Set([
  // text-decoration-style and thickness: no colour.
  'solid',
  'double',
  'dotted',
  'dashed',
  'wavy',
  'auto',
  'from-font',
]);
const DIVIDE_KEYWORDS = new Set([
  // divide-x/y widths, reverse and divide-style: no colour.
  'x',
  'y',
  'x-reverse',
  'y-reverse',
  'solid',
  'dashed',
  'dotted',
  'double',
  'hidden',
  'none',
]);
const RING_KEYWORDS = new Set(['inset']); // ring-inset moves the ring inside; no colour.

const PREFIXES = [
  'bg',
  'text',
  'fill',
  'stroke',
  'border',
  'ring',
  'outline',
  'from',
  'via',
  'to',
  'shadow',
  'divide',
  'placeholder',
  'caret',
  'accent',
  'decoration',
];
const SIDES = /^(x|y|s|e|t|r|b|l)(-|$)/;

// Arbitrary-value hints that name a non-colour type (`bg-[length:...]`, `text-[length:...]`, `bg-[url(...)]`).
const NON_COLOUR_HINT = /^(length|size|position|percentage|url|image|angle|number|bg-size|bg-position)[:(]/;
const LITERAL_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;
const NAMED_COLOUR = /^(black|white|red|green|blue|yellow|orange|purple|pink|gray|grey|brown|cyan|magenta|silver|gold)$/i;

const stripAlpha = (name: string) => {
  const slash = name.lastIndexOf('/');
  if (slash <= 0) return name;
  const alpha = name.slice(slash + 1);
  return NUMBER.test(alpha) || alpha.startsWith('[') || alpha.startsWith('(') ? name.slice(0, slash) : name;
};

const checkArbitrary = (rawInner: string): string | null => {
  const inner = rawInner.replace(/^color:/, ''); // the `color:` hint names the type; the value after it is what counts
  if (NON_COLOUR_HINT.test(inner) && !LITERAL_COLOUR.test(inner.replace(/^[a-z-]+:/, ''))) return null;
  if (LITERAL_COLOUR.test(inner)) return `literal colour in [${inner}]`;
  for (const match of inner.matchAll(/var\((--[\w-]+)/g)) {
    const name = match[1] ?? '';
    if (!VARIABLES.has(name) && !name.startsWith('--tw-')) return `${name} is not a Fenix variable`;
  }
  if (NAMED_COLOUR.test(inner)) return `colour name [${inner}]`;
  return null;
};

// Returns why the value after the prefix is not something Fenix generates, or null when it is fine or not a colour.
const checkValue = (prefix: string, rawValue: string): string | null => {
  let value = rawValue;
  if (value.startsWith('(--')) {
    const variable = stripAlpha(value).slice(1, -1).split(',')[0] ?? '';
    return VARIABLES.has(variable) ? null : `${variable} is not a Fenix variable`;
  }
  const bracket = value.indexOf('[');
  if (bracket === 0) return checkArbitrary(stripAlpha(value).slice(1, -1));
  value = stripAlpha(value);
  if (NUMBER.test(value) || FRACTION.test(value)) return null; // widths, offsets, percentages: no colour

  if (prefix === 'shadow') {
    if (value.startsWith('inset-')) value = value.slice(6);
    return SHADOWS.has(value) || COLOURS.has(value) ? null : 'not a Fenix shadow or colour';
  }
  if (prefix === 'fill' && value.startsWith('mode-')) return null; // fill-mode-*: animation-fill-mode from tw-animate-css
  if (prefix === 'bg') {
    if (BG_KEYWORDS.has(value) || BG_PATTERNS.some((pattern) => pattern.test(value))) return null;
  }
  if (prefix === 'text' && (TEXT_KEYWORDS.has(value) || FONT_SIZES.has(value))) return null; // text size, alignment
  if (prefix === 'border') {
    if (value === '' || BORDER_KEYWORDS.has(value) || BORDER_WIDTHS.has(value) || value.startsWith('spacing-')) return null;
    const side = SIDES.exec(value);
    if (side) {
      value = value.slice(side[0].length);
      if (value === '' || NUMBER.test(value) || BORDER_WIDTHS.has(value)) return null;
      if (value.startsWith('[')) return checkArbitrary(value.slice(1, -1));
    }
  }
  if (prefix === 'ring') {
    if (RING_KEYWORDS.has(value) || RING_WIDTHS.has(value)) return null;
    if (value.startsWith('offset-')) {
      value = value.slice(7);
      if (NUMBER.test(value) || value === 'focus') return null; // ring-offset width
      if (value.startsWith('[')) return checkArbitrary(value.slice(1, -1));
    }
  }
  if (prefix === 'outline') {
    if (OUTLINE_KEYWORDS.has(value)) return null;
    if (value.startsWith('offset-')) return null; // outline-offset: a length, no colour
  }
  if (prefix === 'decoration' && (DECORATION_KEYWORDS.has(value) || NUMBER.test(value))) return null;
  if (prefix === 'divide' && DIVIDE_KEYWORDS.has(value)) return null;
  if (prefix === 'divide' && /^(x|y)-/.test(value)) return null; // divide-x-2: a width
  if ((prefix === 'fill' || prefix === 'stroke') && value === 'none') return null;
  if (prefix === 'accent' && value === 'auto') return null;
  return COLOURS.has(value) ? null : 'not a colour Fenix defines';
};

const splitVariants = (token: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of token) {
    if (char === '[' || char === '(') depth++;
    if (char === ']' || char === ')') depth--;
    if (char === ':' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts;
};

const checkToken = (token: string): string | null => {
  const utility = splitVariants(token).at(-1)?.replace(/^!|!$/g, '') ?? '';
  const dash = utility.indexOf('-');
  if (dash <= 0) return null;
  const prefix = utility.slice(0, dash);
  if (!PREFIXES.includes(prefix)) return null;
  return checkValue(prefix, utility.slice(dash + 1));
};

const blankOutComments = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/.*$/gm, (match) => match.replace(/[^\n\s]/g, ' '));

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });

const findOffenders = (source: string): { line: number; token: string; why: string }[] => {
  const text = blankOutComments(source);
  const found: { line: number; token: string; why: string }[] = [];
  for (const literal of text.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*|(?<=`)(?:\\.|[^`\\])*)\1/g)) {
    const start = literal.index + 1;
    // `id: 'from-fenix'` is an identifier, not a class.
    if (/\bid:\s*$/.test(text.slice(0, literal.index))) continue;
    const lineStart = text.lastIndexOf('\n', literal.index) + 1;
    const onToneLine = /\btone\b/.test(text.slice(lineStart, text.indexOf('\n', literal.index)));
    for (const chunk of (literal[2] ?? '').matchAll(/[^\s"'`{}$]+/g)) {
      const token = chunk[0] ?? '';
      if (token.endsWith(';')) continue; // a CSS declaration value (`transform-box: fill-box;`), not a class
      // `tone="text-muted"` is a value of Fenix Text's tone prop, not a class.
      if (onToneLine && (token === 'text-muted' || token === 'text-disabled')) continue;
      const why = checkToken(token);
      if (why) found.push({ line: text.slice(0, start + chunk.index).split('\n').length, token, why });
    }
  }
  return found;
};

describe('Fenix colour names', () => {
  it('reads real names from Fenix', () => {
    expect(COLOURS.has('primary-foreground')).toBe(true);
    expect(COLOURS.has('foreground')).toBe(false);
    expect(SHADOWS.has('surface')).toBe(true);
    expect(VARIABLES.has('--primary')).toBe(true);
  });

  it('flags names Fenix does not generate', () => {
    const bad =
      'fill-card text-foreground bg-muted shadow-cards-sm via-card/0 dark:hover:bg-red-500 bg-[#fff] bg-[var(--nope)] border-t-muted ring-offset-card';
    expect(findOffenders(`const a = '${bad}';`).map((o) => o.token)).toEqual(bad.split(' '));
  });

  it('passes Fenix names and non-colour utilities', () => {
    const good =
      'bg-surface text-primary/80 fill-current shadow-surface shadow-none text-sm text-start border border-2 border-t border-border bg-linear-to-b from-primary/10 via-transparent to-accent bg-[var(--primary)] ring-focus ring-offset-focus bg-[length:10px_10px]';
    expect(findOffenders(`const a = "${good}";`)).toEqual([]);
  });

  it('uses only names Fenix defines in app/src', () => {
    const failures = sourceFiles('src').flatMap((file) =>
      findOffenders(readFileSync(file, 'utf8')).map((o) => `${file}:${o.line}  ${o.token}  (${o.why})`),
    );
    expect(failures, `Names Fenix does not define (use an existing Fenix token or part):\n${failures.join('\n')}`).toEqual([]);
  });
});
