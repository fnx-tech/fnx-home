import { FALLBACK_LANGUAGE, languageCatalog, type WordList } from './words';

/**
 * Words that sit beside the code that uses them (a card's, a feature's, a look's) and load with the language: a part of the catalog
 * (`languageCatalog.attach`) so that `load(code)` brings them in with the frame's words.
 */
export interface WordSource {
  /** Loads this source's words for a language. Resolves at once when it has none for it, or they are loaded. */
  load: (code: string) => Promise<void>;
  isLoaded: (code: string) => boolean;
}

/** The language code in the name of a words file: `./words/ar.json` is `ar`. */
export function codeOfFile(path: string): string | undefined {
  return /\/([^/]+)\.json$/.exec(path)?.[1];
}

export interface LoadedWordSource<W> extends WordSource {
  /** The words in `code` when they are loaded, else the English ones. */
  get: (code: string) => W;
  /** The words of every language loaded now, English first. */
  loaded: () => readonly W[];
}

/** A language code to the loader of its words, from `import.meta.glob` over a folder's words files (the English file is left out). */
export function loadersByFile<W>(files: Readonly<Record<string, () => Promise<W>>>): Record<string, () => Promise<W>> {
  const loaders: Record<string, () => Promise<W>> = {};
  for (const [path, importFile] of Object.entries(files)) {
    const code = codeOfFile(path);
    if (code && code !== FALLBACK_LANGUAGE) loaders[code] = importFile;
  }
  return loaders;
}

/**
 * A source over words: `english` is bundled and always loaded, `files` maps each other language to the import of its words, each
 * its own chunk fetched only when that language is asked for.
 */
export function createWordSource<W>(english: W, files: Readonly<Record<string, () => Promise<W>>>): LoadedWordSource<W> {
  const loaders = new Map<string, () => Promise<W>>(Object.entries(files));
  const loaded = new Map<string, W>([[FALLBACK_LANGUAGE, english]]);
  const pending = new Map<string, Promise<void>>();

  function load(code: string): Promise<void> {
    const importFile = loaders.get(code);
    if (loaded.has(code) || !importFile) return Promise.resolve();
    let started = pending.get(code);
    if (!started) {
      started = importFile().then(
        (words) => {
          loaded.set(code, words);
          pending.delete(code);
        },
        (error: unknown) => {
          // A failed load can be tried again.
          pending.delete(code);
          throw error;
        },
      );
      pending.set(code, started);
    }
    return started;
  }

  return {
    load,
    isLoaded: (code) => loaded.has(code) || !loaders.has(code),
    get: (code) => loaded.get(code) ?? english,
    loaded: () => [...loaded.values()],
  };
}

/**
 * The words of one folder, attached to the catalog: `english` is the folder's `en.json`, `files` is `import.meta.glob` (with
 * `import: 'default'`, the English file left out) over the others. Use it with a top-level `await`, so that a module loaded late
 * (a lazy section) is ready, with the current language's words, when its importer first draws.
 */
export async function attachWords(
  english: WordList,
  files: Readonly<Record<string, () => Promise<WordList>>>,
): Promise<LoadedWordSource<WordList>> {
  const source = createWordSource<WordList>(english, loadersByFile(files));
  await languageCatalog.attach(source);
  return source;
}

export interface FolderWords<W> extends WordSource {
  /** The words files of every folder in the languages loaded now, by path (`<root>/<folder>/words/<code>.json`), English included. */
  all: () => Record<string, W>;
}

/**
 * The words of many folders (every card's, every engine's) as one source. `english` is `import.meta.glob(..., { eager: true })` over the
 * English files, `files` the same without `eager` over the others; a language loads the files of all folders at once.
 */
export async function attachFolderWords<W>(
  english: Readonly<Record<string, W>>,
  files: Readonly<Record<string, () => Promise<W>>>,
): Promise<FolderWords<W>> {
  const byCode = new Map<string, string[]>();
  for (const path of Object.keys(files)) {
    const code = codeOfFile(path);
    if (code && code !== FALLBACK_LANGUAGE) byCode.set(code, [...(byCode.get(code) ?? []), path]);
  }
  const loaders: Record<string, () => Promise<Record<string, W>>> = {};
  for (const [code, paths] of byCode) {
    loaders[code] = async () => {
      const entries = await Promise.all(paths.map(async (path) => [path, await (files[path] as () => Promise<W>)()] as const));
      return Object.fromEntries(entries);
    };
  }
  const source = createWordSource<Record<string, W>>({ ...english }, loaders);
  await languageCatalog.attach(source);
  return { load: source.load, isLoaded: source.isLoaded, all: () => Object.assign({}, ...source.loaded()) };
}
