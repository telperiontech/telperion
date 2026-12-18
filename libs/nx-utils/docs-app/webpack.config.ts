import type { Configuration } from 'webpack';
import { docsRemoteConfig, withSitemap } from '@osw/build';
import { sitemap } from './sitemap';

/** Guide pages are markdown files, imported as strings */
function markdownAsSource(config: Configuration): void {
	config.module?.rules?.push({ test: /\.md$/, type: 'asset/source' });
}

export default docsRemoteConfig('osw/nx-utils', markdownAsSource, withSitemap(sitemap));
