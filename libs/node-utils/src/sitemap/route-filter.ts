/**
 * Picks routes by path: a string is one path (`'/404'`), or every path under a prefix when it ends with
 * `/*` (`'/admin/*'` matches `/admin` and `/admin/users`); a `RegExp` is tested against the path.
 */
export type RoutePattern = string | RegExp;

/**
 * Whether a route path matches one of the patterns
 *
 * ```typescript
 * import { matchesRoute } from '@telperion/node-utils/sitemap';
 *
 * matchesRoute('/admin/users', ['/admin/*']); // true
 * matchesRoute('/404', ['/404', /^\/drafts\//]); // true
 * ```
 *
 * @param path A route path, e.g. `/pricing`
 * @param patterns The patterns to test
 */
export function matchesRoute(path: string, patterns: readonly RoutePattern[]): boolean {
  return patterns.some(pattern =>
    typeof pattern !== 'string'
      ? pattern.test(path)
      : pattern.endsWith('/*')
        ? path === pattern.slice(0, -2) || path.startsWith(pattern.slice(0, -1))
        : path === pattern,
  );
}
