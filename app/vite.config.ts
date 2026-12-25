import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fenixUi } from '@fenix/ui/vite';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import { writeServiceWorker } from './scripts/build-sw.mjs';
import { joinedFiles } from './scripts/joined-files.ts';
import { learnPlugin } from './scripts/learn-plugin.ts';
import { pageHeadPlugin } from './scripts/page-head-plugin.ts';
import { seoPlugin } from './scripts/seo-plugin.ts';

const appModules = fileURLToPath(new URL('./node_modules/', import.meta.url));
const fenixRoot = fs.realpathSync(`${appModules}@fenix/ui`);

// The alias sends every react, react-dom and react/jsx-runtime import to this app's copy, so React is loaded once.
// The React Compiler memoises components, so the code never uses useMemo, useCallback or memo by hand.
let outDir = fileURLToPath(new URL('./dist', import.meta.url));

let failed = false;

export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    fenixUi(),
    tailwindcss(),
    // the tool list as plain links in index.html, for search engines
    seoPlugin(fileURLToPath(new URL('./src/platform/tools/tools.fixture.json', import.meta.url))),
    // /about, /extension and /make-home each with their own head, as files of their own
    pageHeadPlugin(fileURLToPath(new URL('.', import.meta.url))),
    // the learn pages (app/learn/): one index.html per ready page in the build, every page in dev
    learnPlugin({
      root: fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, ''),
      learnDir: fileURLToPath(new URL('./learn', import.meta.url)),
    }),
    // the saved copy of the app (plan C6): sw.js lists the built files, so it is written after the bundle is on disk
    {
      name: 'fnx-service-worker',
      apply: 'build',
      configResolved(config) {
        outDir = config.build.outDir.startsWith('/')
          ? config.build.outDir
          : fileURLToPath(new URL(config.build.outDir, `file://${config.root}/`));
      },
      // A failed build leaves no dist/index.html; writing the worker then would hide the real error behind a missing-file one.
      buildEnd(error) {
        failed = error !== undefined;
      },
      closeBundle() {
        // Fenix's Tailwind scan builds with these plugins too and writes nothing, so there is no dist to list.
        if (!failed && process.env.FENIX_UI_SCAN !== '1') writeServiceWorker(outDir);
      },
    },
  ],
  resolve: {
    // Fenix's chart frame hands its measured size to the app's chart through recharts' own context, so two copies draw a 0x0 chart.
    dedupe: ['react', 'react-dom', 'recharts'],
    alias: { react: `${appModules}react`, 'react-dom': `${appModules}react-dom` },
  },
  build: {
    rolldownOptions: {
      // The joined files import each other in circles; without the strict order a style registers before the registry exists.
      output: {
        strictExecutionOrder: true,
        codeSplitting: joinedFiles([fileURLToPath(new URL('./src', import.meta.url)), `${fenixRoot}/dist`]),
      },
    },
  },
  // Fenix is not pre-bundled, so the dev server serves its dist as it is and a rebuild there shows at once.
  optimizeDeps: { exclude: ['@fenix/ui'] },
  server: {
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), fenixRoot] },
  },
});
