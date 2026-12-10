import type { ApiRoutes } from '@osw/lab/server';
import { robotsTxt } from '@telperion/node-utils/sitemap/robots-txt';
import { matchesRoute } from '@telperion/node-utils/sitemap/route-filter';
import { sitemapXml } from '@telperion/node-utils/sitemap/sitemap-xml';

/**
 * The sitemaps guide's demo: the files `writeSitemap` writes, built from a fixed list of prerendered
 * routes; `?exclude=` takes the `exclude` patterns
 */
export class SitemapDemo {
	static readonly #origin = 'https://example.com';
	static readonly #routes = ['/', '/pricing', '/guides', '/guides/setup', '/drafts/launch', '/404'];

	static readonly routes: ApiRoutes = {
		'GET sitemap.xml': async (_request, url) => ({
			response: new Response(
				sitemapXml({
					origin: SitemapDemo.#origin,
					routes: SitemapDemo.#routes.filter((route) => !matchesRoute(route, url.searchParams.getAll('exclude'))),
					lastmod: '2026-12-01',
				}),
				{ headers: { 'content-type': 'application/xml' } },
			),
		}),
		'GET robots.txt': async () => ({
			response: new Response(robotsTxt({ sitemap: `${SitemapDemo.#origin}/sitemap.xml`, disallow: ['/drafts/'] }), {
				headers: { 'content-type': 'text/plain' },
			}),
		}),
	};
}
