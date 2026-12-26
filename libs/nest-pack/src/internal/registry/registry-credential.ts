/**
 * Reads the credential a registry's client (npm, Docker, Gradle, …) sends in `Authorization`.
 *
 * Internal to this package: not exported.
 */
export class RegistryCredential {
  /** Reads the credential of each scheme, lower case */
  static readonly #SCHEMES: Readonly<Record<string, (value: string) => string | undefined>> = {
    bearer: value => value,
    basic: value => RegistryCredential.#basic(Buffer.from(value, 'base64').toString('utf8')),
  };

  /**
   * npm sends `Bearer <token>`. Docker, Gradle and SwiftPM (`.netrc`) send `Basic` with the token as the password, or as the
   * user name when the password is empty.
   *
   * @param authorization The `Authorization` header
   * @returns The credential, or `undefined` without one
   */
  static of(authorization: string | undefined): string | undefined {
    const [scheme = '', value = ''] = (authorization ?? '').trim().split(/\s+/, 2);

    return (value && RegistryCredential.#SCHEMES[scheme.toLowerCase()]?.(value)) || undefined;
  }

  /** `user:password` → the password, or else the user */
  static #basic(decoded: string): string | undefined {
    const [user, ...password] = decoded.split(':');

    return password.join(':') || user || undefined;
  }
}
