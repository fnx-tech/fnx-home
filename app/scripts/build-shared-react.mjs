// Builds frame/react-19.3.js: React and React DOM of this app's own version as one plain script that sets the globals React and ReactDOM.
// The homepage puts its text into the sealed frame of a widget whose info says "react": true, ahead of the widget's code.
// The file never changes once published (widgets and the rules name its fingerprint): a new React version gets a new file name.
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

export const SHARED_REACT_NAME = 'react-19.3.js';
const OUT = fileURLToPath(new URL(`../../frame/${SHARED_REACT_NAME}`, import.meta.url));

export async function buildSharedReact() {
  const dir = await mkdtemp(join(tmpdir(), 'fnx-react-'));
  try {
    const entry = join(dir, 'entry.js');
    await writeFile(
      entry,
      "import * as React from 'react';\nimport * as ReactDOM from 'react-dom';\nimport { createRoot, hydrateRoot } from 'react-dom/client';\nglobalThis.React = React;\nglobalThis.ReactDOM = { ...ReactDOM, createRoot, hydrateRoot };\n",
    );
    const bundle = await rolldown({
      input: entry,
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      resolve: { modules: [fileURLToPath(new URL('../node_modules', import.meta.url))] },
      transform: { define: { 'process.env.NODE_ENV': '"production"' } },
    });
    const { output } = await bundle.generate({ format: 'iife', minify: true });
    await bundle.close();
    return output[0].code;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const fingerprint = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await buildSharedReact();
  await writeFile(OUT, code, 'utf8');
  console.log(`${SHARED_REACT_NAME}: ${Buffer.byteLength(code)} bytes, sha256 ${fingerprint(code)}`);
  await readFile(OUT);
}
