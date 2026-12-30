/// <reference types='vitest' />
import { defineConfig } from 'vite';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/libs/app-kit',
  plugins: [nxViteTsPaths()],
  test: {
    watch: false,
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    // Checks what createSession infers, which the running specs do not show
    typecheck: { enabled: true, include: ['testing/**/*.spec-d.ts'], tsconfig: './tsconfig.spec.json' },
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/libs/app-kit',
      provider: 'v8' as const,
    },
  },
}));
