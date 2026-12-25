import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    // Take the ES builds (module) of Fenix's dependencies; their CJS builds would require react from the Fenix folder.
    resolve: {
      mainFields: ['module', 'jsnext:main', 'jsnext'],
      // The table library inside Fenix reaches react through use-sync-external-store, a CJS file that would take react
      // from the Fenix folder; this copy takes the app's react, so React is loaded once.
      alias: [
        {
          find: /^use-sync-external-store\/(.*)$/,
          replacement: `${fileURLToPath(new URL('./node_modules/use-sync-external-store/', import.meta.url))}$1`,
        },
      ],
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test-setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
      // Tests that open a lazy sheet load its modules while they run; with a worker on every core the cores are oversubscribed
      // and those tests pass 5 seconds (all workers' module requests also queue on the one dev server).
      maxWorkers: 6,
      // Vitest must bundle the installed Fenix package (not load it natively) so the react alias in vite.config.ts applies to it.
      server: { deps: { inline: [/@fenix\/ui/] } },
    },
  }),
);
