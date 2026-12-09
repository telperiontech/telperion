import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';

import { bareHost } from './bare-host';
import { isPublicAddress } from './is-public-address';
import { NonPublicAddressError } from './non-public-address-error';

/**
 * The address to connect to for a host, once every address the host resolves to is public ({@link isPublicAddress})
 *
 * Resolves the host with the system resolver (`dns.lookup`, all addresses in their order), so an IP literal resolves
 * to itself; the brackets of a URL's IPv6 host (`[2001:db8::1]`) are dropped first. Connect to the address it gives,
 * not to the host again: a second lookup may answer differently (DNS rebinding). {@link publicOnlyConnector} does
 * that for `fetch` and undici.
 *
 * ```typescript
 * const address = await resolvePublic(new URL(userUrl).hostname);
 * ```
 *
 * @param host A host name or IP address, e.g. a URL's `hostname`
 * @returns The first address of the host
 * @throws NonPublicAddressError when the host does not resolve, or any of its addresses is not public
 */
export async function resolvePublic(host: string): Promise<string> {
  // A host that does not resolve has no public address either
  const addresses = (await lookup(bareHost(host), { all: true, verbatim: true }).catch((): LookupAddress[] => []))
    .map(({ address }) => address);

  return [addresses[0]].find(address => address !== undefined && addresses.every(isPublicAddress))
    ?? Promise.reject(new NonPublicAddressError(host, addresses));
}
