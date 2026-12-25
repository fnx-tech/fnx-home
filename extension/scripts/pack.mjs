// Packs the extension into one zip per browser: `node extension/scripts/pack.mjs [chrome|firefox] [--out <folder>]` (both browsers without an argument).
// No dependency: the zip is written here. Output goes to extension/dist/ (never committed).
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = ['chrome', 'firefox'];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data) {
  let c = 0xffffffff;
  for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** The files of one browser's package: `{ name, data }`, with the target's manifest as `manifest.json`. */
export function filesFor(target) {
  const files = [{ name: 'manifest.json', data: readFileSync(join(root, `manifest.${target}.json`)) }];
  for (const folder of ['src', '_locales']) {
    for (const path of walk(join(root, folder))) {
      const inner = relative(join(root, folder), path).split('\\').join('/');
      files.push({ name: folder === 'src' ? inner : `${folder}/${inner}`, data: readFileSync(path) });
    }
  }
  return files.sort((a, b) => a.name.localeCompare(b.name));
}

/** A zip of the files (deflate), with a fixed date so the same files always give the same bytes. */
export function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const DOS_TIME = 0;
  const DOS_DATE = (46 << 9) | (1 << 5) | 1; // 2026-01-01
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // names are UTF-8
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    parts.push(local, nameBytes, packed);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(DOS_TIME, 12);
    entry.writeUInt16LE(DOS_DATE, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

/** Writes `dist/<target>/` (the unpacked folder, for loading in a browser by hand) and `dist/fnx-tools-<target>-<version>.zip`. */
export function pack(target, outDir = join(root, 'dist')) {
  const files = filesFor(target);
  const { version } = JSON.parse(files.find((file) => file.name === 'manifest.json').data.toString('utf8'));
  const folder = join(outDir, target);
  rmSync(folder, { recursive: true, force: true });
  for (const { name, data } of files) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), data);
  }
  const zipPath = join(outDir, `fnx-tools-${target}-${version}.zip`);
  writeFileSync(zipPath, zip(files));
  return zipPath;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = args.indexOf('--out');
  const outDir = flag >= 0 ? resolve(args.splice(flag, 2)[1] ?? '') : join(root, 'dist');
  const wanted = args[0];
  if (wanted && !TARGETS.includes(wanted)) {
    console.error(`Unknown target "${wanted}". Use chrome or firefox.`);
    process.exit(1);
  }
  for (const target of wanted ? [wanted] : TARGETS) console.log(pack(target, outDir));
}
