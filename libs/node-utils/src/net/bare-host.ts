/**
 * A host without the brackets a URL puts around an IPv6 address (`[::1]` → `::1`); other hosts as they are
 *
 * @internal
 */
export function bareHost(host: string): string {
  return host.replace(/^\[(.*)\]$/, '$1');
}
