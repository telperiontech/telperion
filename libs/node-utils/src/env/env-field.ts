import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';

import { EnvFieldError } from './env-field-error';
import { HostAllowlist } from '../net/host-allowlist';
import { IdentityAllowlist } from './identity-allowlist';

/**
 * Reads one environment variable for {@link defineEnv} fields
 *
 * Gets the trimmed value, or `undefined` when the variable is unset, empty or whitespace only. Throws an
 * {@link EnvFieldError} for a value it can't read.
 */
export type EnvParser<T> = (value: string | undefined) => T;

/**
 * Parsers of common environment variable types, for the `fields` of {@link defineEnv}
 *
 * Without a fallback, an unset variable is `undefined`. Any `(value: string | undefined) => T` function is a
 * parser too (e.g. `parseTrustProxy`).
 *
 * ```typescript
 * const validateEnv = defineEnv({
 *   fields: {
 *     PORT: EnvField.number(3000),
 *     DB_SSL: EnvField.boolean(false),
 *     CORS_ORIGIN: EnvField.list(),
 *     REDIS_HOST: EnvField.string('localhost'),
 *     API_URL: EnvField.url('http://localhost:3000'),
 *   },
 * });
 * ```
 */
export abstract class EnvField {
  /** Accepted spellings of booleans, lowercase */
  static readonly #booleans: Readonly<Record<string, boolean>> = { true: true, false: false, 1: true, 0: false };

  /**
   * The value as it is
   *
   * @param fallback The value of an unset variable
   */
  static string(): EnvParser<string | undefined>;
  static string(fallback: string): EnvParser<string>;
  static string(fallback?: string): EnvParser<string | undefined> {
    return value => value ?? fallback;
  }

  /**
   * A finite number (`'5432'`, `'0.5'`, `'1e3'`); anything else is a problem: `must be a number`
   *
   * @param fallback The value of an unset variable
   */
  static number(): EnvParser<number | undefined>;
  static number(fallback: number): EnvParser<number>;
  static number(fallback?: number): EnvParser<number | undefined> {
    return value => (value === undefined ? fallback : EnvField.#finite(Number(value)));
  }

  /**
   * `true`/`false` (any case) or `1`/`0`; anything else is a problem: `must be true or false`
   *
   * @param fallback The value of an unset variable
   */
  static boolean(): EnvParser<boolean | undefined>;
  static boolean(fallback: boolean): EnvParser<boolean>;
  static boolean(fallback?: boolean): EnvParser<boolean | undefined> {
    return value => (value === undefined ? fallback : (EnvField.#booleans[value.toLowerCase()] ?? EnvField.#invalid('must be true or false')));
  }

  /**
   * An `http` or `https` address (e.g. `'https://api.example.com/'`), as the URL standard writes it and without
   * trailing slashes, so a path can follow it: `` `${env.API_URL}/users` ``. Anything else is a problem, an address
   * without a scheme (`'localhost:3000'`) included: `must be an http or https URL`
   *
   * @param fallback The address of an unset variable, read like a set one
   */
  static url(): EnvParser<string | undefined>;
  static url(fallback: string): EnvParser<string>;
  static url(fallback?: string): EnvParser<string | undefined> {
    return (value = fallback) => (value === undefined ? undefined : EnvField.#address(URL.parse(value)));
  }

  /**
   * A comma-separated list (e.g. `'https://a.example.com, https://b.example.com'`); items are trimmed and empty
   * ones dropped
   *
   * @param fallback The items of an unset variable
   */
  static list(fallback: readonly string[] = []): EnvParser<string[]> {
    return value => (value === undefined ? [...fallback] : value.split(',').map(item => item.trim()).filter(Boolean));
  }

  /**
   * A comma-separated list of emails or `<issuer URL>|<subject>` OpenID Connect identities (e.g. `'ops@example.com,
   * https://idp.example.com|248289761001'`), as an {@link IdentityAllowlist}: `includes({ email, issuer, subject })`
   * matches emails case-insensitively and identities exactly. Any other entry is a problem: `must be a
   * comma-separated list of emails or <issuer URL>|<subject> identities`
   *
   * @param fallback The entries of an unset variable; by default nobody
   */
  static identities(fallback: readonly string[] = []): EnvParser<IdentityAllowlist> {
    const list = EnvField.list(fallback);

    return (value) => IdentityAllowlist.from(list(value));
  }

  /**
   * A comma-separated list of hosts a server may reach for URLs its users enter (e.g. `'idp.example.com,
   * *.example.org'`), as a {@link HostAllowlist}: `admits(host)` matches a host exactly, or `*.<domain>` its
   * subdomains, case-insensitively. An empty list admits every host. Any other entry is a problem: `must be a
   * comma-separated list of hosts, IP addresses or *.<domain> wildcards`
   *
   * @param fallback The entries of an unset variable; by default none, which admits every host
   */
  static hosts(fallback: readonly string[] = []): EnvParser<HostAllowlist> {
    const list = EnvField.list(fallback);
    const entry = (host: string): string =>
      [host].find(HostAllowlist.isEntry) ?? EnvField.#invalid('must be a comma-separated list of hosts, IP addresses or *.<domain> wildcards');

    return value => HostAllowlist.from(list(value).map(entry));
  }

  static #finite(value: number): number {
    return Number.isFinite(value) ? value : EnvField.#invalid('must be a number');
  }

  static #address(url: URL | null): string {
    return url && /^https?:$/.test(url.protocol) ? withoutTrailingSlash(url.href) : EnvField.#invalid('must be an http or https URL');
  }

  static #invalid(problem: string): never {
    throw new EnvFieldError(problem);
  }
}
