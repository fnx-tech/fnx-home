import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BACKGROUND_ENGINES } from '../../looks/background/backgroundEngines';
import { checkCardFolder, checkCardParts, checkOutside } from './contract';
import { discoverCards } from './discover';
import { groupFolders } from './folders';
import { lazyRender } from './lazy';
import { toGridCards } from './registry';
import type { CardFolder, CardSpec, CardWords } from './types';

const FIXTURES = './fixtures/';
const fixtureSpecs = import.meta.glob<CardSpec>('./fixtures/*/card.tsx', { eager: true, import: 'card' });
const fixtureWords = import.meta.glob<CardWords>('./fixtures/*/words/*.json', { eager: true, import: 'default' });
const fixtures = groupFolders(FIXTURES, fixtureSpecs, fixtureWords);
const fixture = (name: string): CardFolder => {
  const found = fixtures.find((f) => f.folder === name);
  if (!found) throw new Error(`no fixture ${name}`);
  return found;
};
const withSpec = (patch: Partial<CardSpec>): CardFolder => {
  const sample = fixture('sample');
  if (!sample.spec) throw new Error('sample has no spec');
  return { ...sample, spec: { ...sample.spec, ...patch } };
};

// '../../cards/*/**/*' matched no file at all (so the network check read nothing and passed); '**' alone finds them.
const realParts = import.meta.glob<string>(['../../cards/**/*.{ts,tsx}', '!../../cards/**/*.test.{ts,tsx}'], {
  eager: true,
  query: '?raw',
  import: 'default',
});

describe('the card folders in src/cards (FT-C1, FT-C2, FT-C4, FT-C5)', () => {
  it('keep the card contract', () => {
    expect(discoverCards(['en', 'ar']).flatMap(checkCardFolder)).toEqual([]);
  });
  it('do not call the network from their parts', () => {
    expect(checkCardParts(realParts)).toEqual([]);
  });
  it('read every card part (a check that reads nothing proves nothing)', () => {
    const folders = discoverCards(['en']).map((f) => f.folder);
    for (const folder of folders) {
      expect(
        Object.keys(realParts).some((path) => path.includes(`/cards/${folder}/`)),
        `no part of ${folder} was read`,
      ).toBe(true);
    }
  });
  it('do not include the test fixtures', () => {
    expect(discoverCards(['en']).map((f) => f.folder)).not.toContain('sample');
    expect(discoverCards(['en']).map((f) => f.folder)).not.toContain('strip');
  });
});

describe('the background engines (FT-C5)', () => {
  it('declare their outside addresses with address, reason and when', () => {
    expect(BACKGROUND_ENGINES.flatMap((engine) => checkOutside(`engine ${engine.id}`, engine.outside ?? []))).toEqual([]);
    expect(BACKGROUND_ENGINES.find((engine) => engine.id === 'video')?.outside?.length).toBeGreaterThan(0);
  });
  it('fail an outside address that lacks its reason', () => {
    expect(checkOutside('engine x', [{ address: 'https://a.example', reason: '', when: 'on open' }])).toHaveLength(1);
  });
});

describe('the registry', () => {
  it('turns the fixture card into a grid card in the current language', () => {
    const [en] = toGridCards([fixture('sample')], 'en');
    const [ar] = toGridCards([fixture('sample')], 'ar');
    expect(en).toMatchObject({
      id: 'sample',
      label: 'Sample',
      sizes: [
        { w: 1, h: 1 },
        { w: 2, h: 1 },
      ],
    });
    expect(ar?.label).toBe('بطاقة تجريبية');
    render(<div>{en?.render({ w: 2, h: 1, size: '2x1' })}</div>);
    expect(screen.getByText('Wide view')).toBeInTheDocument();
  });
});

describe('the contract check', () => {
  it('passes the good fixture', () => {
    expect(checkCardFolder(fixture('sample'))).toEqual([]);
  });
  it('passes a free-size card with options and built-in copies', () => {
    expect(checkCardFolder(fixture('strip'))).toEqual([]);
  });
  it('wants sizes unless the card is free-size', () => {
    const strip = fixture('strip');
    if (!strip.spec) throw new Error('strip has no spec');
    const { freeResize: _freeResize, ...fixed } = strip.spec;
    expect(checkCardFolder({ ...strip, spec: fixed })).toContain(
      'src/cards/strip: the card offers no sizes. Add at least one to sizes, for example { w: 1, h: 1 }.',
    );
  });
  it('fails free-size bounds that do not hold together', () => {
    const strip = fixture('strip');
    const spec = strip.spec;
    if (!spec) throw new Error('strip has no spec');
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: { minW: 5, maxW: 3, minH: 1, maxH: 2 } } })).toEqual([
      'src/cards/strip: freeResize has a smallest size above its largest. Make minW <= maxW and minH <= maxH.',
      'src/cards/strip: the starting size 4x1 is outside freeResize. Pick a size inside its bounds.',
    ]);
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: { minW: 1, maxW: 30, minH: 1, maxH: 2 } } })).toEqual([
      "src/cards/strip: freeResize maxW 30 is wider than the grid's 20 columns. Make it 20 or less.",
    ]);
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: { minW: 0, maxW: 3, minH: 1, maxH: 2 } } })).toEqual([
      'src/cards/strip: freeResize needs whole cells of 1 or more in minW, maxW, minH and maxH.',
    ]);
  });
  it('calls a freeResize function with the defaults and checks what it returns', () => {
    const strip = fixture('strip');
    const spec = strip.spec;
    if (!spec) throw new Error('strip has no spec');
    const seen: unknown[] = [];
    const good = (options: object) => {
      seen.push(options);
      return { minW: 2, maxW: 12, minH: 1, maxH: 4 };
    };
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: good } })).toEqual([]);
    expect(seen).toEqual([{ name: '', showName: true }]);
    const reversed = () => ({ minW: 5, maxW: 3, minH: 1, maxH: 2 });
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: reversed } })).toContain(
      'src/cards/strip: freeResize has a smallest size above its largest. Make minW <= maxW and minH <= maxH.',
    );
    const throws = () => {
      throw new Error('boom');
    };
    expect(checkCardFolder({ ...strip, spec: { ...spec, freeResize: throws } })).toEqual([
      'src/cards/strip: freeResize failed when called with the default options. Make it return the bounds for any options.',
    ]);
  });
  it('gives Fenix the bounds a freeResize function returns for each card or copy options', () => {
    const strip = fixture('strip');
    const spec = strip.spec;
    if (!spec) throw new Error('strip has no spec');
    const wide = { ...spec, freeResize: (o: { name?: string }) => ({ minW: o.name === 'AI' ? 8 : 3, maxW: 12, minH: 1, maxH: 4 }) };
    const [ai, study] = toGridCards([{ ...strip, spec: wide }], 'en');
    expect(ai?.freeResize).toEqual({ minW: 8, maxW: 12, minH: 1, maxH: 4 });
    expect(study?.freeResize).toEqual({ minW: 3, maxW: 12, minH: 1, maxH: 4 });
    const data = {
      copies: [],
      storedOptions: (id: string) => (id === 'strip-study' ? { name: 'AI' } : undefined),
      surfaceOf: () => 'default',
    };
    const [, changed] = toGridCards([{ ...strip, spec: wide }], 'en', data as never);
    expect(changed?.freeResize).toEqual({ minW: 3, maxW: 12, minH: 1, maxH: 4 });
  });
  it('names a card from its options when the spec has nameOf, and from its words when nameOf gives nothing', () => {
    const strip = fixture('strip');
    const spec = strip.spec;
    if (!spec) throw new Error('strip has no spec');
    const plain = toGridCards([strip], 'en').map((card) => card.label);
    const named = { ...spec, nameOf: (o: { name?: string }, language: string) => (o.name ? `Named ${o.name} ${language}` : undefined) };
    const labels = toGridCards([{ ...strip, spec: named }], 'ar').map((card) => card.label);
    expect(labels).toEqual(['Named AI ar', 'Named Study ar']);
    const silent = { ...spec, nameOf: () => undefined };
    expect(toGridCards([{ ...strip, spec: silent }], 'en').map((card) => card.label)).toEqual(plain);
  });
  it('fails bad options and bad built-in copies', () => {
    const strip = fixture('strip');
    const spec = strip.spec;
    if (!spec?.options || !spec.copies) throw new Error('strip lacks options or copies');
    const bad = {
      ...spec,
      options: { ...spec.options, version: 0, defaults: [] as unknown as Record<string, unknown> },
      copies: {
        builtIn: [
          { id: 'other-ai', options: {}, locked: true as const },
          { id: 'strip-2', options: {}, locked: true as const },
          { id: 'strip-x', nameKey: 'card.strip.missing', options: {}, locked: false as unknown as true },
          { id: 'strip-x', options: {}, locked: true as const },
        ],
        openKeys: ['nothing'],
      },
    };
    expect(checkCardFolder({ ...strip, spec: bad })).toEqual([
      'src/cards/strip: options.version must be a whole number of 1 or more. Raise it when the shape of the options changes.',
      'src/cards/strip: options.defaults must be an object. Give every option its default value.',
      'src/cards/strip: the built-in copy "other-ai" must be the card id, a dash and a kebab-case name (for example "strip-ai").',
      'src/cards/strip: the built-in copy "strip-2" ends in a number, which copies the visitor makes use. Give it a name.',
      'src/cards/strip: the built-in copy "strip-x" must have locked: true.',
      'src/cards/strip: words/en.json has no "card.strip.missing" (the name of "strip-x"). Add it.',
      'src/cards/strip: words/ar.json has no "card.strip.missing" (the name of "strip-x"). Add it.',
      'src/cards/strip: the built-in copy "strip-x" is listed twice. Give each copy its own id.',
      'src/cards/strip: copies.openKeys names "nothing", which is not an option in options.defaults. Fix the name.',
    ]);
  });
  it('wants options when a card lists built-in copies', () => {
    const strip = fixture('strip');
    if (!strip.spec) throw new Error('strip has no spec');
    const { options: _options, ...bare } = strip.spec;
    expect(checkCardFolder({ ...strip, spec: bare })).toContain(
      'src/cards/strip: copies.builtIn needs options (the defaults a Duplicate starts from). Add options.',
    );
  });
  it('names the missing Arabic words file', () => {
    expect(checkCardFolder(fixture('no-arabic'))).toEqual([
      'src/cards/no-arabic: words/ar.json is missing. Add it, with the same keys as the other language.',
    ]);
  });
  it('names a key missing in one language', () => {
    const sample = fixture('sample');
    const folder = { ...sample, words: { ...sample.words, ar: { 'card.sample.name': 'بطاقة تجريبية' } } };
    expect(checkCardFolder(folder)).toEqual([
      'src/cards/sample: words/ar.json has no "card.sample.wide". Add it (written by meaning, FT-W1).',
    ]);
  });
  it('fails a card with no sizes', () => {
    expect(checkCardFolder(withSpec({ sizes: [] }))).toContain(
      'src/cards/sample: the card offers no sizes. Add at least one to sizes, for example { w: 1, h: 1 }.',
    );
  });
  it('fails a card with more than three sizes', () => {
    const sizes = [1, 2, 3, 4].map((w) => ({ w, h: 1 }));
    expect(checkCardFolder(withSpec({ sizes }))).toEqual(['src/cards/sample: the card offers 4 sizes. Keep at most 3 (FT-C3).']);
  });
  it('lets a card raise its limit with maxSizes, but no further (FT-C3 e)', () => {
    const sizes = [1, 2, 3, 4].map((w) => ({ w, h: 1 }));
    expect(checkCardFolder(withSpec({ sizes, maxSizes: 4 }))).toEqual([]);
    expect(checkCardFolder(withSpec({ sizes: [...sizes, { w: 5, h: 1 }], maxSizes: 4 }))).toEqual([
      'src/cards/sample: the card offers 5 sizes. Keep at most 4 (FT-C3).',
    ]);
  });
  it('fails a size wider than the grid', () => {
    expect(
      checkCardFolder(
        withSpec({
          sizes: [
            { w: 1, h: 1 },
            { w: 21, h: 1 },
          ],
        }),
      ),
    ).toEqual(["src/cards/sample: the size 21x1 is wider than the grid's 20 columns. Make it 20 wide or less."]);
  });
  it('fails a starting size it does not offer, an id unlike its folder and an undeclared reason', () => {
    const findings = checkCardFolder(
      withSpec({ id: 'other', startSize: { w: 2, h: 2 }, outside: [{ address: 'https://api.example', reason: '', when: 'on open' }] }),
    );
    expect(findings).toEqual([
      'src/cards/sample: the id is "other" but must be the folder name. Set id to "sample".',
      'src/cards/sample: the starting size 2x2 is not one of its sizes. Pick one of sizes.',
      'src/cards/sample: an outside address lacks its address, reason or when it is contacted. Fill all three (FT-C5).',
    ]);
  });
  it('fails a folder with words but no definition', () => {
    const [folder] = groupFolders('./c/', {}, { './c/Bad_Name/words/en.json': {} });
    expect(folder && checkCardFolder(folder)).toEqual([
      'src/cards/Bad_Name: the folder name must be kebab-case (for example "date-time"). Rename the folder.',
      'src/cards/Bad_Name: words/ar.json is missing. Add it, with the same keys as the other language.',
      'src/cards/Bad_Name: card.tsx with `export const card = defineCard({...})` is missing. Add it (see contracts/card.md).',
    ]);
  });
  it('finds a part that calls the network itself', () => {
    expect(
      checkCardParts({ 'src/cards/x/useX.ts': 'const r = await fetch(url);', 'src/cards/x/ok.ts': 'export const fetched = 1;' }),
    ).toEqual(["src/cards/x/useX.ts: a card's parts must not call the network themselves (FT-C4). Use a data client from src/platform/."]);
  });
});

describe('a card that fails (K4c)', () => {
  const failing = (render: CardSpec['render']): CardFolder => ({ ...withSpec({ render }) });
  const open = (folder: CardFolder, language: 'en' | 'ar' = 'en') => {
    const [card] = toGridCards([folder], language);
    render(<div>{card?.render({ w: 1, h: 1, size: '1x1' })}</div>);
  };

  it('shows the failed state in that card and Retry mounts it again', () => {
    let broken = true;
    const Bad = () => {
      if (broken) throw new Error('boom');
      return <p>Recovered</p>;
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(failing(() => <Bad />));
    expect(screen.getByText("This widget couldn't load")).toBeInTheDocument();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByText('Recovered')).toBeInTheDocument();
    quiet.mockRestore();
  });

  it('says it in Arabic', () => {
    const Bad = (): never => {
      throw new Error('boom');
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(
      failing(() => <Bad />),
      'ar',
    );
    expect(screen.getByText('تعذّر تحميل هذه البطاقة')).toBeInTheDocument();
    quiet.mockRestore();
  });

  it('survives a lazy import that fails, and loads on Retry', async () => {
    let reachable = false;
    const render_ = lazyRender(async () => {
      if (!reachable) throw new Error('chunk');
      return () => <p>Loaded</p>;
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(failing(render_ as CardSpec['render']));
    expect(await screen.findByText("This widget couldn't load")).toBeInTheDocument();
    reachable = true;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Loaded')).toBeInTheDocument();
    quiet.mockRestore();
  });

  it('offline: a failed file shows the error and Retry calls the loader again, with no reload and no mark', async () => {
    window.sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    let calls = 0;
    let reachable = false;
    const render_ = lazyRender(async () => {
      calls += 1;
      if (!reachable) throw new TypeError(`Failed to fetch dynamically imported module: ${window.location.origin}/assets/Clock-abc.js`);
      return () => <p>Loaded</p>;
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(failing(render_ as CardSpec['render']));
    expect(await screen.findByText("This widget couldn't load")).toBeInTheDocument();
    const before = calls;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText("This widget couldn't load")).toBeInTheDocument();
    expect(calls).toBeGreaterThan(before);
    reachable = true;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Loaded')).toBeInTheDocument();
    expect(window.sessionStorage.length).toBe(0);
    vi.unstubAllGlobals();
    quiet.mockRestore();
  });
});
