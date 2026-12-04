import type { Configuration } from 'webpack';
import { docsRemoteConfig, withSitemap } from '@osw/build';
import { sitemap } from './sitemap';

/**
 * `Docs/public-path.ts` needs the runtime URL of its own chunk: webpack must not inline
 * `import.meta.url` as the source path.
 */
function keepRuntimeImportMeta(config: Configuration): void {
	config.module?.rules?.push({ test: /Docs[\\/]public-path\.ts$/, parser: { importMeta: false } });
}

export default docsRemoteConfig('osw/beacon', keepRuntimeImportMeta, withSitemap(sitemap));
