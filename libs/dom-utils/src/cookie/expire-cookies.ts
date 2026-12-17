/**
 * Options of {@link expireCookies}
 */
export interface ExpireCookiesOptions {
  /** The document whose cookies to expire; the global `document` by default */
  document?: Document;
  /** The paths the cookies may have been set for; `['/']` by default */
  paths?: readonly string[];
}

/**
 * Expires the cookies whose names match, wherever they may have been set: host-only, and for the host and every
 * parent domain (`app.example.com`, `example.com`, `com`), for each of the given paths.
 *
 * `document.cookie` does not tell a cookie's domain or path, and a cookie is only removed by writing it again with
 * the same ones; scripts such as analytics tags set theirs on the widest domain they may. So every scope is tried,
 * and the browser ignores the ones it would not have allowed (a public suffix, another site's domain).
 *
 * ```ts
 * import { expireCookies } from '@telperion/dom-utils/cookie/expire-cookies';
 *
 * expireCookies(/^_ga(_|$)/); // Google Analytics' `_ga` and `_ga_<id>` cookies
 * ```
 *
 * Only cookies visible to scripts can be removed: `HttpOnly` cookies are left to the server.
 *
 * @param match The names to expire: a name, or a pattern the name matches
 * @param options The document and the cookies' paths
 * @returns The names of the matching cookies that were expired
 */
export function expireCookies(match: string | RegExp, { document = globalThis.document, paths = ['/'] }: ExpireCookiesOptions = {}): string[] {
  const matches = matcher(match);
  const names = [...new Set(document.cookie.split(';').map(cookie => cookie.split('=', 1)[0].trim()))].filter(matches);
  const scopes = domainScopes(document.location.hostname).flatMap(domain => paths.map(path => `; Path=${path}${domain}`));

  names.flatMap(name => scopes.map(scope => `${name}=; Max-Age=0${scope}`)).forEach(expired => (document.cookie = expired));

  return names;
}

/** A name or a pattern as one test of a name */
function matcher(match: string | RegExp): (name: string) => boolean {
  const pattern = match instanceof RegExp ? match : new RegExp(`^${match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

  return name => name !== '' && pattern.test(name);
}

/** The `Domain` attributes a cookie of the host may have: none (host-only), the host and each parent domain */
function domainScopes(hostname: string): string[] {
  const labels = hostname.split('.');

  return ['', ...labels.map((_, index) => `; Domain=${labels.slice(index).join('.')}`)];
}
