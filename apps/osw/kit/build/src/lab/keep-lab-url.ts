import type { Configuration } from 'webpack';

/**
 * `LabUrl` (`@osw/lab/page`) needs the runtime URL of the chunk it is bundled in: webpack must
 * neither inline `import.meta.url` as the source path nor treat `new URL('lab/…', import.meta.url)`
 * as an asset to bundle (the lab is a separate build, copied in by `build/app`).
 */
export function keepLabUrl(config: Configuration): void {
	config.module?.rules?.push({ test: /kit[\\/]lab[\\/]src[\\/]page[\\/]lab-url\.ts$/, parser: { importMeta: false, url: false } });
}
