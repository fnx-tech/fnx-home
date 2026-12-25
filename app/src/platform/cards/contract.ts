import type { CardFreeResize } from '@fenix/ui/card-grid';
import { sizeKey } from '@fenix/ui/card-grid';
import type { CardFolder, CardOutsideAddress, CardSpec } from './types';

/** The widest homepage grid (the desktop class, src/features/home/defaultLayout.ts); a card wider than this never fits. */
export const GRID_COLUMNS = 20;
export const MAX_SIZES = 3;

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const OUTSIDE_CALL = /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b/;

/** The findings for one card folder (FT-C1, FT-C2, FT-C5, FT-W1); empty when it keeps the contract. */
export function checkCardFolder({ folder, spec, words }: CardFolder): string[] {
  const at = `src/cards/${folder}`;
  const findings: string[] = [];
  if (!KEBAB.test(folder)) findings.push(`${at}: the folder name must be kebab-case (for example "date-time"). Rename the folder.`);
  for (const language of ['en', 'ar'] as const) {
    if (!words[language]) findings.push(`${at}: words/${language}.json is missing. Add it, with the same keys as the other language.`);
  }
  if (words.en && words.ar) {
    for (const key of Object.keys(words.en)) {
      if (!(key in words.ar)) findings.push(`${at}: words/ar.json has no "${key}". Add it (written by meaning, FT-W1).`);
    }
    for (const key of Object.keys(words.ar)) {
      if (!(key in words.en)) findings.push(`${at}: words/en.json has no "${key}". Add it, or remove it from words/ar.json.`);
    }
  }
  if (!spec) {
    findings.push(`${at}: card.tsx with \`export const card = defineCard({...})\` is missing. Add it (see contracts/card.md).`);
    return findings;
  }
  if (spec.id !== folder) findings.push(`${at}: the id is "${spec.id}" but must be the folder name. Set id to "${folder}".`);
  for (const language of ['en', 'ar'] as const) {
    const list = words[language];
    if (list && !(spec.nameKey in list)) findings.push(`${at}: words/${language}.json has no "${spec.nameKey}" (the card's name). Add it.`);
  }
  if (spec.sizes.length === 0 && !spec.freeResize)
    findings.push(`${at}: the card offers no sizes. Add at least one to sizes, for example { w: 1, h: 1 }.`);
  const limit = spec.maxSizes ?? MAX_SIZES;
  if (spec.sizes.length > limit) findings.push(`${at}: the card offers ${spec.sizes.length} sizes. Keep at most ${limit} (FT-C3).`);
  for (const box of spec.sizes) {
    if (!Number.isInteger(box.w) || !Number.isInteger(box.h) || box.w < 1 || box.h < 1) {
      findings.push(`${at}: the size ${sizeKey(box)} is not whole cells. Use whole numbers of 1 or more.`);
    } else if (box.w > GRID_COLUMNS) {
      findings.push(
        `${at}: the size ${sizeKey(box)} is wider than the grid's ${GRID_COLUMNS} columns. Make it ${GRID_COLUMNS} wide or less.`,
      );
    }
  }
  if (spec.sizes.length > 0 && !spec.sizes.some((box) => sizeKey(box) === sizeKey(spec.startSize))) {
    findings.push(`${at}: the starting size ${sizeKey(spec.startSize)} is not one of its sizes. Pick one of sizes.`);
  }
  findings.push(...checkFreeResize(at, spec), ...checkOptions(at, spec), ...checkCopies(at, spec, words));
  findings.push(...checkOutside(at, spec.outside));
  return findings;
}

/** The outside addresses a card or a background engine declares: each needs its address, reason and when (FT-C5). */
export function checkOutside(at: string, outside: readonly CardOutsideAddress[]): string[] {
  return outside.flatMap((item) =>
    !item.address || !item.reason || !item.when
      ? [`${at}: an outside address lacks its address, reason or when it is contacted. Fill all three (FT-C5).`]
      : [],
  );
}

const isWhole = (value: number) => Number.isInteger(value) && value >= 1;

/** The bounds a card declares; a function is called with the defaults (a throw is a finding, so the check never crashes). */
function boundsOf(spec: CardSpec): CardFreeResize | undefined | 'throws' {
  const { freeResize } = spec;
  if (typeof freeResize !== 'function') return freeResize;
  try {
    return freeResize(spec.options?.defaults ?? {});
  } catch {
    return 'throws';
  }
}

function checkFreeResize(at: string, spec: CardSpec): string[] {
  const bounds = boundsOf(spec);
  if (!bounds) return [];
  if (bounds === 'throws')
    return [`${at}: freeResize failed when called with the default options. Make it return the bounds for any options.`];
  const { minW, maxW, minH, maxH } = bounds;
  if (![minW, maxW, minH, maxH].every(isWhole)) {
    return [`${at}: freeResize needs whole cells of 1 or more in minW, maxW, minH and maxH.`];
  }
  const findings: string[] = [];
  if (minW > maxW || minH > maxH)
    findings.push(`${at}: freeResize has a smallest size above its largest. Make minW <= maxW and minH <= maxH.`);
  if (maxW > GRID_COLUMNS)
    findings.push(`${at}: freeResize maxW ${maxW} is wider than the grid's ${GRID_COLUMNS} columns. Make it ${GRID_COLUMNS} or less.`);
  if (spec.sizes.length === 0) {
    const { w, h } = spec.startSize;
    if (w < minW || w > maxW || h < minH || h > maxH) {
      findings.push(`${at}: the starting size ${sizeKey(spec.startSize)} is outside freeResize. Pick a size inside its bounds.`);
    }
  }
  return findings;
}

function checkOptions(at: string, spec: CardSpec): string[] {
  const { options } = spec;
  if (!options) return [];
  const findings: string[] = [];
  if (!Number.isInteger(options.version) || options.version < 1) {
    findings.push(`${at}: options.version must be a whole number of 1 or more. Raise it when the shape of the options changes.`);
  }
  if (typeof options.defaults !== 'object' || options.defaults === null || Array.isArray(options.defaults)) {
    findings.push(`${at}: options.defaults must be an object. Give every option its default value.`);
  }
  return findings;
}

function checkCopies(at: string, spec: CardSpec, words: CardFolder['words']): string[] {
  const { copies } = spec;
  if (!copies) return [];
  const findings: string[] = [];
  const builtIn = copies.builtIn ?? [];
  if (builtIn.length > 0 && !spec.options) {
    findings.push(`${at}: copies.builtIn needs options (the defaults a Duplicate starts from). Add options.`);
  }
  const defaultKeys = Object.keys(spec.options?.defaults ?? {});
  const seen = new Set<string>();
  for (const copy of builtIn) {
    const name = copy.id.startsWith(`${spec.id}-`) ? copy.id.slice(spec.id.length + 1) : undefined;
    if (name === undefined || !KEBAB.test(name)) {
      findings.push(
        `${at}: the built-in copy "${copy.id}" must be the card id, a dash and a kebab-case name (for example "${spec.id}-ai").`,
      );
    } else if (/^\d+$/.test(name)) {
      findings.push(`${at}: the built-in copy "${copy.id}" ends in a number, which copies the visitor makes use. Give it a name.`);
    }
    if (seen.has(copy.id)) findings.push(`${at}: the built-in copy "${copy.id}" is listed twice. Give each copy its own id.`);
    seen.add(copy.id);
    if (copy.locked !== true) findings.push(`${at}: the built-in copy "${copy.id}" must have locked: true.`);
    if (copy.nameKey) {
      for (const language of ['en', 'ar'] as const) {
        const list = words[language];
        if (list && !(copy.nameKey in list))
          findings.push(`${at}: words/${language}.json has no "${copy.nameKey}" (the name of "${copy.id}"). Add it.`);
      }
    }
  }
  for (const key of copies.openKeys ?? []) {
    if (!defaultKeys.includes(key))
      findings.push(`${at}: copies.openKeys names "${key}", which is not an option in options.defaults. Fix the name.`);
  }
  return findings;
}

/** The findings for a card's own source files (FT-C4); `parts` maps a path to its text, tests left out. */
export function checkCardParts(parts: Record<string, string>): string[] {
  const findings: string[] = [];
  for (const [path, text] of Object.entries(parts)) {
    if (OUTSIDE_CALL.test(text)) {
      findings.push(`${path}: a card's parts must not call the network themselves (FT-C4). Use a data client from src/platform/.`);
    }
  }
  return findings;
}
