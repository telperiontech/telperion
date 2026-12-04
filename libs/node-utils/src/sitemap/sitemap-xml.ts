import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

/**
 * Options of {@link sitemapXml}
 */
export interface SitemapXmlOptions {
  /** Where the site is served, e.g. `https://example.com` (with the base path, if any) */
  origin: string;

  /** Route paths, e.g. `['/', '/pricing']`; listed sorted and once each */
  routes: readonly string[];

  /** `<lastmod>` of every URL: a date, or a string written as is (e.g. `'2026-12-04'`) */
  lastmod?: Date | string;
}

const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/**
 * A `sitemap.xml` (sitemaps.org protocol) listing the routes as absolute URLs
 *
 * ```typescript
 * import { sitemapXml } from '@telperion/node-utils/sitemap';
 *
 * sitemapXml({ origin: 'https://example.com', routes: ['/', '/pricing'], lastmod: new Date() });
 * ```
 *
 * @param options The site's origin, its routes and their last modification
 * @returns The XML document
 */
export function sitemapXml({ origin, routes, lastmod }: SitemapXmlOptions): string {
  const base = withoutTrailingSlash(origin);
  const modified = lastmod === undefined ? '' : `<lastmod>${typeof lastmod === 'string' ? lastmod : lastmod.toISOString().slice(0, 10)}</lastmod>`;
  const urls = [...new Set(routes.map(route => (route.startsWith('/') ? route : `/${route}`)))]
    .sort()
    .map(path => `  <url><loc>${escapeXml(`${base}${path}`)}</loc>${modified}</url>`);

  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, char => XML_ENTITIES[char]);
}
