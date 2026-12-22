/// <reference types='vitest' />
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig } from 'vite';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../../node_modules/.vite/libs/nx-utils-e2e',
  plugins: [nxViteTsPaths()],
  test: {
    watch: false,
    globals: true,
    environment: 'node',
    include: ['**/*.e2e.spec.ts'],
    reporters: ['default'],
    // Installs Nx from npm and runs whole publish chains
    testTimeout: 120_000,
    hookTimeout: 300_000,
  },
}));
