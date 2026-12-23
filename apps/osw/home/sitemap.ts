import type { SitemapOptions } from '@osw/build';
// Relative: `@osw/docs` also exports React components, which don't load in Node
import { pageTitle, SITE_DESCRIPTION, SITE_TITLE } from '../kit/docs/src/meta/page-title';
import { AGENTS_PATH, agentsPage } from './src/Home/data/agents';

/**
 * Home's pages, for the heads the shell's build writes. They are the shell's own URLs, so its
 * `src/sitemap.xml` lists them and home publishes no sitemap.
 */
export const sitemap: SitemapOptions = {
	pages: () => [
		{ path: '/', title: SITE_TITLE, description: SITE_DESCRIPTION },
		{ path: AGENTS_PATH, title: pageTitle(agentsPage.title, SITE_TITLE), description: agentsPage.description },
	],
};
