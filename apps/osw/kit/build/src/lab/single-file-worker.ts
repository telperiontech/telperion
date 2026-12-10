import type { Configuration } from 'webpack';

/**
 * A `labConfig` step for labs whose Service Worker shares modules with the lab page (e.g. rxjs):
 * a classic Service Worker is one file, so it may neither `import` a chunk shared with the page nor
 * `import()` a lazy one. Dynamic imports are bundled eagerly and no chunks are split off.
 */
export function singleFileWorker(config: Configuration): void {
	config.module = {
		...config.module,
		parser: {
			...config.module?.parser,
			javascript: { ...config.module?.parser?.['javascript'], dynamicImportMode: 'eager' },
		},
	};
	config.optimization = { ...config.optimization, splitChunks: false, runtimeChunk: false };
}
