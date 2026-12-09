/**
 * Thrown by {@link resolvePublic} (and so by connections of {@link publicOnlyConnector}) for a host that does not
 * resolve, or that resolves to at least one address that is not public
 */
export class NonPublicAddressError extends Error {
  override readonly name = 'NonPublicAddressError';

  /**
   * @param host The host as it was asked for
   * @param addresses The addresses it resolved to; empty when it did not resolve
   */
  constructor(
    readonly host: string,
    readonly addresses: readonly string[],
  ) {
    super(`${host} does not resolve to public addresses only`);
  }
}
