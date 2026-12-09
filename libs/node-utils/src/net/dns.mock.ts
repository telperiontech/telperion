import type { LookupAddress } from 'node:dns';
import * as dns from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Answers of the mocked `dns/promises.lookup` for specs, by host; IP literals resolve to themselves, any other host
 * fails with `ENOTFOUND`, so no spec reaches the network. Call `jest.mock('node:dns/promises')` in the spec first.
 *
 * @internal
 */
export function mockLookup(answers: Readonly<Record<string, readonly string[]>>): jest.Mock {
  const lookup = jest.mocked(dns.lookup) as unknown as jest.Mock;
  const literal = (host: string): string[] => [host].filter(address => isIP(address) !== 0);
  const resolved = (host: string): LookupAddress[] =>
    (answers[host] ?? literal(host)).map(address => ({ address, family: isIP(address) }));

  return lookup.mockImplementation(async (host: string) =>
    [resolved(host)].find(addresses => addresses.length > 0)
      ?? Promise.reject(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' })),
  );
}
