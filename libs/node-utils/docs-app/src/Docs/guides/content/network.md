Guards for servers that fetch URLs their users enter (an identity provider's issuer, a webhook, an avatar URL) against server-side request forgery (SSRF): such a URL must not reach the server's own network, the cloud metadata service or anything else that is not on the public internet.

## Public Only Connector
`publicOnlyConnector(options)` is an undici connector that connects only to public addresses. Each connection resolves its host with `resolvePublic`, then connects to the resolved address, with the host name as the TLS server name, so certificates are still verified against the host. Since every connection is checked, redirects to internal addresses and DNS answers that change between the check and the connection (DNS rebinding) reach nothing either.

```typescript
import { publicOnlyConnector } from '@telperion/node-utils/net';
import { Agent } from 'undici';

const dispatcher = new Agent({ connect: publicOnlyConnector({ rejectUnauthorized: true }) });

await fetch(userUrl, { dispatcher }); // Node's fetch, or undici's fetch and request
```

- A refused host fails the request with a `NonPublicAddressError`: thrown by undici's `request`, the `cause` of undici's `fetch` `TypeError`, and the `cause` message of Node's own `fetch` (which wraps it in an `Error` of its own)
- `options` are those of undici's `buildConnector` (TLS options, `timeout`, keep-alive); `servername` is set per connection
- Requires `undici` 6 or 7 (optional peer dependency); the rest of `net` does not

## Resolve Public
`resolvePublic(host)` gives the address to connect to for a host, once every address it resolves to is public. It resolves with the system resolver (`dns.lookup`, all addresses in their order), so an IP literal resolves to itself and the brackets of a URL's IPv6 host are dropped first. A host that does not resolve, or has any address that is not public, rejects with a `NonPublicAddressError` carrying `host` and the resolved `addresses`. Connect to the address it gives, not to the host again: a second lookup may answer differently.

```typescript
import { resolvePublic } from '@telperion/node-utils/net';

const url = new URL(userUrl);
await resolvePublic(url.hostname); // check a URL when it is entered, e.g. to refuse it with a 400
```

## Is Public Address
`isPublicAddress(address)` tells whether an IP address is on the public internet. It is `false` for the IANA special-purpose ranges (loopback, private, shared CGNAT, link-local, documentation, benchmarking, multicast, reserved; IPv6 unique local, link-local, site-local, NAT64, 6to4, Teredo, …), for an IPv4-mapped IPv6 address of such an IPv4 address (`::ffff:127.0.0.1`), and for anything that is no IP address (a host name, or an IPv6 address in URL brackets).

```typescript
import { isPublicAddress } from '@telperion/node-utils/net';

isPublicAddress('93.184.215.14'); // true
isPublicAddress('169.254.169.254'); // false
isPublicAddress('::ffff:10.0.0.1'); // false
```

## Host Allowlist
`HostAllowlist` lists the hosts such URLs may be on; `EnvField.hosts()` reads one from a comma-separated variable. An entry is a host (`idp.example.com`) or an IP address for that host only, or `*.example.com` for the subdomains of `example.com` at any depth (not `example.com` itself). Matching ignores case, a trailing dot and the brackets of a URL's IPv6 host; international names are written as a URL's `hostname` gives them (`xn--…`). An empty list admits every host. Any other entry makes the variable invalid, and the message never contains it.

```typescript
import { defineEnv, EnvField } from '@telperion/node-utils/env';

const env = defineEnv({ fields: { ISSUER_HOSTS: EnvField.hosts() } })(process.env);
// ISSUER_HOSTS=idp.example.com, *.example.org

env.ISSUER_HOSTS.admits(new URL(issuer).hostname); // idp.example.com, tenant.example.org: true; example.org: false
```

`HostAllowlist.from(entries)` builds one from a list without the environment (a `TypeError` for an invalid entry), and `HostAllowlist.isEntry(entry)` checks one entry. An allowlist only says which names may be asked for: check the addresses as well, with `resolvePublic` or `publicOnlyConnector`, since an admitted name may still resolve to an internal address.
