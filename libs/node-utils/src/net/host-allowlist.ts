import { isIP } from 'node:net';

import { bareHost } from './bare-host';

/**
 * The hosts a server may reach for URLs its users enter (e.g. the issuer of an identity provider), as read by
 * {@link EnvField.hosts}; an empty list admits every host
 *
 * An entry is a host (`idp.example.com`, or an IP address) for that host only, or `*.example.com` for the
 * subdomains of `example.com` at any depth, not `example.com` itself. Hosts are matched case-insensitively, without
 * a trailing dot and without the brackets of a URL's IPv6 host. Write international names as a URL's `hostname`
 * gives them (punycode, `xn--…`).
 *
 * An allowlist only says which names may be asked for: check the addresses too, with {@link resolvePublic} or
 * {@link publicOnlyConnector}, since an admitted name may still resolve to an internal address.
 *
 * ```typescript
 * const hosts = HostAllowlist.from(['idp.example.com', '*.example.org']);
 *
 * hosts.admits('IdP.example.com'); // true
 * hosts.admits('tenant.eu.example.org'); // true
 * hosts.admits('example.org'); // false
 * HostAllowlist.from([]).admits('anything.example.net'); // true
 * ```
 */
export class HostAllowlist {
  static readonly #WILDCARD = /^(\*\.)?(.*)$/;
  static readonly #LABELS = /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/;

  /** The form hosts are compared in: lowercase, without URL brackets and without a trailing dot */
  static #key(host: string): string {
    return bareHost(host.trim().toLowerCase()).replace(/\.$/, '');
  }

  /** Whether a host is an ASCII domain name as a URL writes it (not an IP address, nor a name a URL reads as one) */
  static #isName(host: string): boolean {
    return HostAllowlist.#LABELS.test(host) && isIP(host) === 0 && URL.parse(`https://${host}`)?.hostname === host;
  }

  /** The entries a host matches: itself, and `*.<parent>` for each of its parent domains */
  static #candidateKeys(host: string): string[] {
    const labels = HostAllowlist.#key(host).split('.');

    return [labels.join('.'), ...labels.slice(1).map((_, index) => `*.${labels.slice(index + 1).join('.')}`)];
  }

  /**
   * Whether an entry is valid: a domain name, an IP address, or `*.` and a domain name
   *
   * @param entry The entry, trimmed or not
   */
  static isEntry(entry: string): boolean {
    const [, wildcard = '', host = ''] = HostAllowlist.#WILDCARD.exec(HostAllowlist.#key(entry)) ?? [];

    return HostAllowlist.#isName(host) || (wildcard === '' && isIP(host) !== 0);
  }

  /**
   * An allowlist of these entries
   *
   * @param entries Hosts, IP addresses or `*.<domain>` wildcards; none admits every host
   * @throws TypeError when an entry is none of these (without the entry in the message)
   */
  static from(entries: readonly string[]): HostAllowlist {
    const valid = entries.map(entry => [entry].find(HostAllowlist.isEntry) ?? HostAllowlist.#invalid());

    return new HostAllowlist(new Set(valid.map(HostAllowlist.#key)));
  }

  static #invalid(): never {
    throw new TypeError('Host allowlist entries must be host names, IP addresses or *.<domain> wildcards');
  }

  readonly #keys: ReadonlySet<string>;

  private constructor(keys: ReadonlySet<string>) {
    this.#keys = keys;
  }

  /** How many entries the list has (duplicates counted once); `0` admits every host */
  get size(): number {
    return this.#keys.size;
  }

  /**
   * Whether the list admits a host: the list is empty, names the host, or names `*.<domain>` of a domain the host is
   * under
   *
   * @param host A host name or IP address, e.g. a URL's `hostname`
   */
  admits(host: string): boolean {
    return this.#keys.size === 0 || HostAllowlist.#candidateKeys(host).some(key => this.#keys.has(key));
  }
}
