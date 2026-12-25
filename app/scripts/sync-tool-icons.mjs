// Copies each tool's own icon from fnx-tools into app/public/tool-icons/<id>.<ext>, so the page ships them from our own
// site (C10, FT-N1), and records the shipped address as `icon` on the tool in src/platform/tools/tools.fixture.json.
// Run by hand: `npm run sync:tool-icons` from app/. Not part of the build. Reads tools/*/tool.json of fnx-tools:
// a clone beside this repo by default, or the folder in the FNX_TOOLS_DIR environment variable.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOLS = join(process.env.FNX_TOOLS_DIR ?? join(HERE, '..', '..', '..', 'fnx-tools'), 'tools');
const OUT = join(HERE, '..', 'public', 'tool-icons');
const FIXTURE = join(HERE, '..', 'src', 'platform', 'tools', 'tools.fixture.json');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const shipped = new Map();
for (const folder of readdirSync(TOOLS, { withFileTypes: true })) {
  if (!folder.isDirectory()) continue;
  const manifest = join(TOOLS, folder.name, 'tool.json');
  if (!existsSync(manifest)) continue;
  const tool = JSON.parse(readFileSync(manifest, 'utf8'));
  if (!tool.icon) continue;
  const source = join(TOOLS, folder.name, tool.icon);
  if (!existsSync(source)) throw new Error(`${tool.id}: icon "${tool.icon}" is not in ${folder.name}/`);
  const file = `${tool.id}${extname(tool.icon)}`;
  copyFileSync(source, join(OUT, file));
  shipped.set(tool.id, `/tool-icons/${file}`);
}

const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'));
for (const tool of fixture.tools) {
  const icon = shipped.get(tool.id);
  if (icon) tool.icon = icon;
  else delete tool.icon;
}
writeFileSync(FIXTURE, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`${shipped.size} icons copied to public/tool-icons/`);
