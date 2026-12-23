/// <reference types='vitest' />
import { defineConfig } from 'vite';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

/** Pure specs (scenes, formatting, the default palette) in Node; elements run in vitest.browser.config.ts */
export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/charts',
  plugins: [nxViteTsPaths()],
  test: {
    watch: false,
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    exclude: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
    coverage: { reportsDirectory: '../../coverage/libs/charts', provider: 'v8' as const },
  },
}));
