import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const modules = path.resolve(process.cwd(), 'node_modules');

function packageFolders(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory() || entry.name.startsWith('.')) return [];
    const folder = path.join(root, entry.name);
    return entry.name.startsWith('@') ? packageFolders(folder) : [folder];
  });
}

/** Every folder that holds recharts: the top one and one inside each installed package's own `node_modules`. */
function rechartsCopies(): string[] {
  const homes = [modules, ...packageFolders(modules).map((folder) => path.join(folder, 'node_modules'))];
  return homes.map((home) => path.join(home, 'recharts')).filter((folder) => fs.existsSync(path.join(folder, 'package.json')));
}

it('the installed tree holds one copy of recharts, so the chart gets the size its Fenix frame measured', () => {
  expect(rechartsCopies()).toEqual([path.join(modules, 'recharts')]);
});

it('the build is told to take one copy of recharts', () => {
  // Read as text: loading the config needs a file address, which jsdom's page address is not.
  const config = fs.readFileSync('vite.config.ts', 'utf8');
  expect(/dedupe: \[([^\]]*)\]/.exec(config)?.[1]).toContain("'recharts'");
});
