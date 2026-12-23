/**
 * The headers of the HTML pages this package answers with: never cached, no referrer, the given policy.
 *
 * Internal to this package: not exported.
 *
 * @param contentSecurityPolicy The pages' `Content-Security-Policy`
 * @param headers More headers, or other values of the default ones
 */
export function pageHeaders(contentSecurityPolicy: string, headers: Readonly<Record<string, string>> = {}): Readonly<Record<string, string>> {
  return Object.freeze({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': contentSecurityPolicy,
    ...headers,
  });
}
