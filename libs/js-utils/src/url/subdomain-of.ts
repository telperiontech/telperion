/**
 * A DNS label: letters, digits and inner hyphens, at most 63 characters
 */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * The subdomain label of a host under a base domain, the inverse of `withSubdomain`, e.g. to find the tenant a
 * request's host names
 *
 * - the base domain itself: `null`
 * - `<label>.<base domain>` with a single valid DNS label: the label
 * - any other host (another domain, a nested subdomain, an invalid label): `undefined`
 *
 * Hosts are compared case-insensitively and the label is returned in lower case. Pass the host without a port
 * (e.g. Express' `request.hostname`).
 *
 * #### Example
 * ```typescript
 * import { subdomainOf } from "@telperion/js-utils/url";
 *
 * subdomainOf('acme.example.com', 'example.com'); // 'acme'
 * subdomainOf('example.com', 'example.com'); // null
 * subdomainOf('a.b.example.com', 'example.com'); // undefined
 * subdomainOf('example.org', 'example.com'); // undefined
 * ```
 *
 * @param host - The host name, without a port
 * @param baseDomain - The domain the labels are put in front of
 * @returns The label, `null` for the base domain itself, `undefined` for a host outside it
 */
export function subdomainOf(host: string, baseDomain: string): string | null | undefined {
  const name = host.toLowerCase();
  const base = baseDomain.toLowerCase();
  const label = name.slice(0, -(base.length + 1));

  return name === base ? null : [label].find(() => name.endsWith(`.${base}`) && LABEL.test(label));
}
