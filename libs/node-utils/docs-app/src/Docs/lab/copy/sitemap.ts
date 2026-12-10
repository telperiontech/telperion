import type { FetchDemoCopy } from '@osw/lab/page';

export const SITEMAP_COPY: FetchDemoCopy = {
	title: 'sitemap.xml and robots.txt',
	code: `// The routes prerendered-routes.json would list
const routes = ['/', '/pricing', '/guides', '/guides/setup', '/drafts/launch', '/404'];

// GET sitemap.xml?exclude=…
sitemapXml({
  origin: 'https://example.com',
  routes: routes.filter((route) => !matchesRoute(route, url.searchParams.getAll('exclude'))),
  lastmod: '2026-12-01',
});

// GET robots.txt
robotsTxt({ sitemap: 'https://example.com/sitemap.xml', disallow: ['/drafts/'] });`,
	cases: [
		{ label: 'Every route', detail: 'sorted, as absolute URLs', request: { method: 'GET', path: 'sitemap.xml' } },
		{
			label: 'Without drafts and the 404 page',
			detail: 'exclude: /drafts/* and /404',
			request: { method: 'GET', path: 'sitemap.xml?exclude=/drafts/*&exclude=/404' },
		},
		{ label: 'robots.txt', detail: 'pointing to the sitemap', request: { method: 'GET', path: 'robots.txt' } },
	],
};
