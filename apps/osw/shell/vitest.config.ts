/// <reference types='vitest' />
import { fileURLToPath } from 'node:url';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig } from 'vite';

/** The build scripts run in Node; specs of browser code ask for jsdom themselves (`@vitest-environment`) */
export default defineConfig({
	root: fileURLToPath(new URL('.', import.meta.url)),
	cacheDir: '../../../node_modules/.vite/apps/osw/shell',
	plugins: [nxViteTsPaths()],
	test: { watch: false, environment: 'node', include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts'] },
});
