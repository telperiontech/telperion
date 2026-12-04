import type { Configuration } from 'webpack';
import { configureSwcForLit, docsRemoteConfig, skipWorkspaceLicense, withSitemap } from '@osw/build';
import { sitemap } from './sitemap';

/**
 * `Docs/lab/lab-url.ts` needs the runtime URL of its own chunk: webpack must neither inline
 * `import.meta.url` as the source path nor treat `new URL('lab/', import.meta.url)`
 * as an asset to bundle (the lab is a separate build, copied in by `build/app`).
 */
function keepRuntimeImportMeta(config: Configuration): void {
	config.module?.rules?.push({ test: /Docs[\\/]lab[\\/]lab-url\.ts$/, parser: { importMeta: false, url: false } });
}

/** Guide pages are markdown files, imported as strings */
function markdownAsSource(config: Configuration): void {
	config.module?.rules?.push({ test: /\.md$/, type: 'asset/source' });
}

export default docsRemoteConfig(
	'osw/sse',
	// Legacy decorators for the lab client's messenger `@Request` stubs, and React's automatic JSX runtime
	(config) => configureSwcForLit(config, { react: true }),
	keepRuntimeImportMeta,
	markdownAsSource,
	skipWorkspaceLicense,
	withSitemap(sitemap),
);
