/**
 * An answer of the npm registry protocol that is not a success: the registry writes it as `{ "error": message }`
 * with its `status` and `headers`. Throw it from the callbacks of {@link createNpmRegistry} (e.g. `authenticate`) to
 * answer with a status of your own; any other error answers **500**.
 */
export class NpmRegistryError extends Error {
  /**
   * @param status The HTTP status, e.g. `404`
   * @param message The message npm shows
   * @param headers Headers of the answer, e.g. `Retry-After`
   */
  constructor(
    readonly status: number,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'NpmRegistryError';
  }

  /**
   * **401** with the `WWW-Authenticate` challenge npm needs to report a sign-in problem rather than "not found"
   *
   * @param realm The realm of the challenge, e.g. `'acme'`
   * @param message The message npm shows
   * @returns The error
   */
  static unauthorized(realm: string, message: string): NpmRegistryError {
    return new NpmRegistryError(401, message, { 'WWW-Authenticate': `Bearer realm="${realm}"` });
  }

  /**
   * **404**, also for packages a reader may not read, so their existence is not revealed
   *
   * @param message The message npm shows
   * @returns The error
   */
  static notFound(message = 'Not found'): NpmRegistryError {
    return new NpmRegistryError(404, message);
  }

  /**
   * **400** for a request the registry does not accept
   *
   * @param message The message npm shows
   * @returns The error
   */
  static badRequest(message: string): NpmRegistryError {
    return new NpmRegistryError(400, message);
  }
}
