import { isIP } from 'node:net';

import { buildConnector } from 'undici';

import { bareHost } from './bare-host';
import { resolvePublic } from './resolve-public';

/** The TLS server name of a host: the host, unless it is an IP address (which TLS does not send) */
function serverName(host: string): string | undefined {
  return [bareHost(host)].find(name => isIP(name) === 0);
}

/**
 * An undici connector that connects only to public addresses, against SSRF when a server fetches URLs its users
 * entered
 *
 * Each connection resolves its host with {@link resolvePublic} and connects to the resolved address, with the host
 * name as the TLS server name (so certificates are still verified against it; none for IP literals). A host with a
 * non-public address fails the request with a {@link NonPublicAddressError} (as `cause` of `fetch`'s `TypeError`),
 * and since every connection is checked, redirects to internal addresses and DNS answers that change between the
 * check and the connection (rebinding) reach nothing either.
 *
 * ```typescript
 * import { Agent } from 'undici';
 *
 * const dispatcher = new Agent({ connect: publicOnlyConnector({ rejectUnauthorized: true }) });
 *
 * await fetch(userUrl, { dispatcher }); // Node's fetch, or undici's
 * ```
 *
 * Requires `undici` (optional peer dependency).
 *
 * @param options Options of undici's `buildConnector` (TLS, timeout, keep-alive, …); its `servername` is replaced
 * by the host of each connection
 */
export function publicOnlyConnector(options: buildConnector.BuildOptions = {}): buildConnector.connector {
  const connect = buildConnector(options);

  return (target, callback) => {
    resolvePublic(target.hostname).then(
      address => connect({ ...target, hostname: address, servername: target.servername || serverName(target.hostname) }, callback),
      (error: Error) => callback(error, null),
    );
  };
}
