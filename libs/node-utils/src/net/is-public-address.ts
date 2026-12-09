import { BlockList, isIP, SocketAddress } from 'node:net';

/** The `BlockList` family of an address by `isIP`; anything else (`0`) is no address */
const FAMILIES: Readonly<Record<number, 'ipv4' | 'ipv6'>> = { 4: 'ipv4', 6: 'ipv6' };
/** Address ranges that are not on the public internet, from the IANA special-purpose address registries */
const NON_PUBLIC = Object.entries({
  ipv4: [
    '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24',
    '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
    '224.0.0.0/4', '240.0.0.0/4',
  ],
  // IPv4-mapped addresses (::ffff:a.b.c.d) are checked against the IPv4 ranges by BlockList itself
  ipv6: [
    '::/96', '64:ff9b::/96', '64:ff9b:1::/48', '100::/64', '2001::/23', '2001:db8::/32', '2002::/16', 'fc00::/7',
    'fe80::/10', 'fec0::/10', 'ff00::/8',
  ],
}).reduce((list, [family, subnets]) => {
  subnets
    .map(subnet => subnet.split('/') as [string, string])
    .forEach(([network, prefix]) => list.addSubnet(network, Number(prefix), family as 'ipv4' | 'ipv6'));

  return list;
}, new BlockList());

/**
 * Whether an IP address is on the public internet: `false` for loopback, private, link-local, shared (CGNAT),
 * documentation, benchmarking, multicast, reserved and other IANA special-purpose ranges, IPv4 and IPv6 (an
 * IPv4-mapped IPv6 address by its IPv4 address), and for anything that is no IP address (a host name, or an IPv6
 * address in URL brackets)
 *
 * ```typescript
 * isPublicAddress('93.184.215.14'); // true
 * isPublicAddress('10.0.0.1'); // false
 * isPublicAddress('::ffff:127.0.0.1'); // false
 * isPublicAddress('example.com'); // false: resolve it first, e.g. with resolvePublic
 * ```
 */
export function isPublicAddress(address: string): boolean {
  const family = FAMILIES[isIP(address)];

  return family !== undefined && !NON_PUBLIC.check(new SocketAddress({ address, family }));
}
