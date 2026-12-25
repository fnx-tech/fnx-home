import fs from 'node:fs';
import path from 'node:path';

const ICON_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/g;
const ICON_FILE = /lucide-react\/dist\/esm\/(?:icons\/([a-z0-9-]+)|(?:createLucideIcon|Icon|context|defaultAttributes|shared\/.*))\.m?js$/;

/** Library code smaller than this many bytes joins a neighbour's file even when a page then loads a little it does not use. */
const SMALL_FILE_BYTES = 20_000;

/** The lucide file name of an imported icon: `Link2Icon` is `link-2`. */
export function iconFileName(name: string): string {
  return name
    .replace(/Icon$/, '')
    .replace(/^Lucide/, '')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();
}

/** The file names of the icons that `code` imports by name. */
export function iconsImportedBy(code: string): string[] {
  return [...code.matchAll(ICON_IMPORT)].flatMap((match) =>
    (match[1] ?? '')
      .split(',')
      .map(
        (part) =>
          part
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0] ?? '',
      )
      .filter((name) => name !== '')
      .map(iconFileName),
  );
}

function iconsUsedIn(folders: string[]): Set<string> {
  const names = new Set<string>();
  for (const folder of folders) {
    for (const entry of fs.readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(tsx?|js)$/.test(entry.name) || entry.name.includes('.test.')) continue;
      for (const name of iconsImportedBy(fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'))) names.add(name);
    }
  }
  return names;
}

/** The chart library and what only it uses; left to the small-file joining, a style's own few lines land in the same file and pull all of it in. Of `use-sync-external-store` only the selector part: the first page needs the rest. */
const CHART_FILE =
  /node_modules\/(?:recharts|victory-vendor|d3-[a-z-]+|internmap|@reduxjs|redux|redux-thunk|reselect|react-redux|immer|es-toolkit|eventemitter3|decimal\.js-light|react-is|tiny-invariant)\/|use-sync-external-store\/(?:cjs\/use-sync-external-store-)?with-selector|@fenix\/ui\/dist\/chart\.js/;

/**
 * Joins the libraries' many small files, so a first visit on a slow line waits for fewer requests.
 * The icons named in the code of `folders` share one file; the rest of lucide stays one file per icon, loaded when picked.
 * The app's own modules stay out: joining the entry module leaves `index.html` without its script.
 */
export function joinedFiles(folders: string[]) {
  const used = iconsUsedIn(folders);
  return {
    includeDependenciesRecursively: false,
    groups: [
      {
        name: 'icons',
        priority: 20,
        test: (id: string) => {
          const match = ICON_FILE.exec(id);
          return match !== null && (match[1] === undefined || used.has(match[1]));
        },
      },
      {
        name: 'chart',
        priority: 15,
        test: (id: string) => CHART_FILE.test(id),
      },
      {
        name: 'library',
        priority: 10,
        test: (id: string) => /node_modules/.test(id) && !/lucide-react|\.css$/.test(id),
        entriesAware: true,
        entriesAwareMergeThreshold: SMALL_FILE_BYTES,
      },
    ],
  };
}
