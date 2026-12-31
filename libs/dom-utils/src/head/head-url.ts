import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

/**
 * An address as a page's `<head>` holds it: an absolute URL as it is, a path appended to the origin (which may have a
 * base path). While the origin is empty the result is a root-relative path.
 *
 * ```ts
 * import { headUrl } from '@telperion/dom-utils/head';
 *
 * headUrl('https://example.com/', '/pricing'); // 'https://example.com/pricing'
 * headUrl('https://example.com', 'https://cdn.example.com/og.png'); // 'https://cdn.example.com/og.png'
 * headUrl('', 'pricing'); // '/pricing'
 * ```
 *
 * @param origin Where the site is served
 * @param url A path or an absolute URL
 */
export function headUrl(origin: string, url: string): string {
  return /^[a-z][a-z\d+.-]*:/i.test(url) ? url : `${withoutTrailingSlash(origin)}${url.startsWith('/') ? '' : '/'}${url}`;
}
