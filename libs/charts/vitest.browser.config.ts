/// <reference types='vitest' />
import * as path from 'path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig } from 'vite';

import { tsSources } from './vite-ts-sources.plugin';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/charts-browser',
  plugins: [nxViteTsPaths(), tsSources()],
  worker: { format: 'es' as const, plugins: () => [nxViteTsPaths()] },
  test: {
    watch: false,
    globals: true,
    browser: {
      enabled: true,
      name: 'chromium',
      provider: 'playwright',
      headless: process.env['HEADLESS'] !== 'false',
      // This repo's dev-port block (AGENTS.md), not Vite's default 5173
      api: 10572,
    },
    include: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
    coverage: { reportsDirectory: path.join(__dirname, '../../coverage/libs/charts-browser'), provider: 'istanbul' },
  },
}));
