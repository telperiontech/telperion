import type { Configuration } from 'webpack';
import { configureSwcForLit, docsRemoteConfig, skipWorkspaceLicense, withSitemap } from '@osw/build';
import { sitemap } from './sitemap';

/** Guide pages are markdown files, imported as strings */
function markdownAsSource(config: Configuration): void {
	config.module?.rules?.push({ test: /\.md$/, type: 'asset/source' });
}

export default docsRemoteConfig(
	'osw/node-utils',
	// React's automatic JSX runtime
	(config) => configureSwcForLit(config, { react: true }),
	markdownAsSource,
	skipWorkspaceLicense,
	withSitemap(sitemap),
);
