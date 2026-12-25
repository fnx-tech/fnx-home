import type { CardFolder, CardSpec, CardWords } from './types';

/** The folder of a path under `root`: its first segment after it, or undefined when the path is not under `root`. */
export function folderOf(path: string, root: string): string | undefined {
  if (!path.startsWith(root)) return undefined;
  return path.slice(root.length).split('/')[0];
}

/**
 * Groups the results of `import.meta.glob` by card folder. `specs` are the `card` exports of `<root><folder>/card.tsx`,
 * `words` the default exports of `<root><folder>/words/<language>.json`.
 */
export function groupFolders(
  root: string,
  specs: Record<string, CardSpec | undefined>,
  words: Record<string, CardWords | undefined>,
): CardFolder[] {
  const byFolder = new Map<string, CardFolder>();
  const entry = (folder: string): CardFolder => {
    let found = byFolder.get(folder);
    if (!found) {
      found = { folder, spec: undefined, words: { en: undefined, ar: undefined } };
      byFolder.set(folder, found);
    }
    return found;
  };
  for (const [path, spec] of Object.entries(specs)) {
    const folder = folderOf(path, root);
    if (folder) entry(folder).spec = spec;
  }
  for (const [path, value] of Object.entries(words)) {
    const folder = folderOf(path, root);
    const language = /\/words\/([^/]+)\.json$/.exec(path)?.[1];
    if (folder && language) entry(folder).words[language] = value;
  }
  return [...byFolder.values()].sort((a, b) => a.folder.localeCompare(b.folder));
}
