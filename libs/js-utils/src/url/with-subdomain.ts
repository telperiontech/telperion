import { withoutTrailingSlash } from './without-trailing-slash';

/**
 * Puts a label in front of a URL's host, e.g. to derive the URL of a tenant from the URL of the instance
 *
 * The path, query and hash stay; trailing slashes are removed from the result, since parsing the URL adds one to a bare
 * origin. Without a label (`null`, `undefined` or `''`) the URL is returned as it is, so one code path serves both the
 * instance and its tenants.
 *
 * #### Example
 * ```typescript
 * import { withSubdomain } from "@telperion/js-utils/url";
 *
 * withSubdomain('https://example.com', 'acme'); // 'https://acme.example.com'
 * withSubdomain('https://example.com/auth/callback', 'acme'); // 'https://acme.example.com/auth/callback'
 * withSubdomain('https://example.com/', null); // 'https://example.com/'
 *
 * const redirectUri = withSubdomain(config.redirectUri, tenant?.slug);
 * ```
 *
 * @param url - An absolute URL
 * @param label - The label to put in front of the host
 * @returns The URL on the host `<label>.<host>`, or `url` without a label
 * @throws when `url` is not an absolute URL and a label is given
 */
export function withSubdomain(url: string, label: string | null | undefined): string {
  return [label].filter((present): present is string => !!present).reduce((current, subdomain) => {
    const prefixed = new URL(current);
    prefixed.hostname = `${subdomain}.${prefixed.hostname}`;

    return withoutTrailingSlash(prefixed.toString());
  }, url);
}
