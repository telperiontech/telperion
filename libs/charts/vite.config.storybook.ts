import * as path from 'path';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { defineConfig } from 'vite';

import { tsSources } from './vite-ts-sources.plugin';

/**
 * Storybook runs on the sources, worker included. The base tsconfig maps `@telperion/messenger/*` to a folder,
 * which Storybook's resolver does not open as `index.ts`, so the one subpath charts uses is named here.
 */
const alias = { '@telperion/messenger/worker': path.join(__dirname, '../messenger/src/worker/index.ts') };

export default defineConfig(() => ({
	root: __dirname,
	cacheDir: '../../node_modules/.vite/libs/charts-storybook',
	resolve: { alias },
	plugins: [nxViteTsPaths(), tsSources()],
	worker: { format: 'es' as const, plugins: () => [nxViteTsPaths()] },
}));
