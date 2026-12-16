import { configureSwcForLit, docsRemoteConfig, withSitemap } from '@osw/build';
import { sitemap } from './sitemap';

export default docsRemoteConfig(
	'osw/dom-utils',
	// Legacy decorators for the lab client's messenger `@Request` stubs, and React's automatic JSX runtime
	(config) => configureSwcForLit(config, { react: true }),
	withSitemap(sitemap),
);
