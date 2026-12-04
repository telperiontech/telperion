import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

import { prerenderedRoutes } from './prerendered-routes';
import { robotsTxt } from './robots-txt';
import { matchesRoute, type RoutePattern } from './route-filter';
import { sitemapXml } from './sitemap-xml';

/**
 * Options of {@link writeSitemap}
 */
export interface WriteSitemapOptions {
  /** The app's output folder (`outputPath`), the one that holds `prerendered-routes.json` */
  distDir: string;

  /** Where the site is served, e.g. `https://example.com` (with the base path, if any) */
  origin: string;

  /**
   * Where the files are written
   *
   * @default `<distDir>/browser`
   */
  outDir?: string;

  /** Routes left out of the sitemap, e.g. `['/404', '/admin/*']` (pages with `noindex`) */
  exclude?: readonly RoutePattern[];

  /** `<lastmod>` of every URL, e.g. the build time */
  lastmod?: Date | string;

  /**
   * Paths crawlers must not visit, written into `robots.txt`; `false` writes no `robots.txt`
   *
   * @default []
   */
  disallow?: readonly string[] | false;
}

/**
 * What {@link writeSitemap} wrote
 */
export interface WrittenSitemap {
  /** The routes listed in the sitemap */
  routes: string[];

  /** The files written */
  files: string[];
}

/**
 * Writes `sitemap.xml` and `robots.txt` for a prerendered Angular app (`outputMode: "static"` or
 * prerendered routes of `"server"`), from the build's `prerendered-routes.json`. Run it after `ng build`;
 * also available as `nu sitemap <distDir> --origin <url>`.
 *
 * ```typescript
 * import { writeSitemap } from '@telperion/node-utils/sitemap';
 *
 * await writeSitemap({ distDir: 'dist/apps/site', origin: 'https://example.com', exclude: ['/404'], lastmod: new Date() });
 * ```
 *
 * @param options The build output, the site's origin and what to leave out
 * @returns The listed routes and the written files
 */
export async function writeSitemap({ distDir, origin, outDir = join(distDir, 'browser'), exclude = [], lastmod, disallow = [] }: WriteSitemapOptions): Promise<WrittenSitemap> {
  const routes = (await prerenderedRoutes(distDir)).filter(route => !matchesRoute(route, exclude));
  const sitemapUrl = `${withoutTrailingSlash(origin)}/sitemap.xml`;
  const files = [
    { path: join(outDir, 'sitemap.xml'), content: sitemapXml({ origin, routes, lastmod }) },
    ...(disallow === false ? [] : [{ path: join(outDir, 'robots.txt'), content: robotsTxt({ sitemap: sitemapUrl, disallow }) }]),
  ];

  await Promise.all(files.map(({ path, content }) => writeFile(path, content)));

  return { routes, files: files.map(({ path }) => path) };
}
