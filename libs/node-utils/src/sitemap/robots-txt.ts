/**
 * Options of {@link robotsTxt}
 */
export interface RobotsTxtOptions {
  /** Absolute URL of the sitemap, written as a `Sitemap:` line */
  sitemap?: string;

  /** Paths crawlers must not visit, e.g. `['/admin/']`; without any, everything is allowed */
  disallow?: readonly string[];

  /** Paths allowed inside disallowed ones */
  allow?: readonly string[];
}

/**
 * A `robots.txt` for all crawlers (`User-agent: *`)
 *
 * ```typescript
 * import { robotsTxt } from '@telperion/node-utils/sitemap';
 *
 * robotsTxt({ sitemap: 'https://example.com/sitemap.xml', disallow: ['/admin/'] });
 * // User-agent: *
 * // Disallow: /admin/
 * //
 * // Sitemap: https://example.com/sitemap.xml
 * ```
 *
 * @param options The sitemap and the (dis)allowed paths
 * @returns The file's text
 */
export function robotsTxt({ sitemap, disallow = [], allow = [] }: RobotsTxtOptions = {}): string {
  const rules = disallow.length
    ? [...allow.map(path => `Allow: ${path}`), ...disallow.map(path => `Disallow: ${path}`)]
    : ['Allow: /'];

  return [['User-agent: *', ...rules], ...(sitemap ? [[`Sitemap: ${sitemap}`]] : [])].map(group => `${group.join('\n')}\n`).join('\n');
}
