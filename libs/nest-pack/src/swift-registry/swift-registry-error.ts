/**
 * An answer of the Swift registry that is not a success, written as problem details (RFC 9457), whose message
 * `swift` and Xcode show. Throw it from the callbacks of `createSwiftRegistry` (e.g. `authenticate`) to answer with a
 * status of your own; any other error answers **500**.
 */
export class SwiftRegistryError extends Error {
  /**
   * @param status The HTTP status, e.g. `404`
   * @param message The message the client shows
   * @param headers Headers of the answer, e.g. `Retry-After`
   */
  constructor(
    readonly status: number,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'SwiftRegistryError';
  }

  /**
   * **401** with a `Basic` challenge
   *
   * @param realm The realm of the challenge, e.g. `'acme'`
   * @param message The message the client shows
   * @returns The error
   */
  static unauthorized(realm: string, message: string): SwiftRegistryError {
    return new SwiftRegistryError(401, message, { 'WWW-Authenticate': `Basic realm="${realm}"` });
  }

  /**
   * **404**, in the same words for what does not exist and for packages a reader may not read, so their existence is
   * not revealed
   *
   * @returns The error
   */
  static notFound(): SwiftRegistryError {
    return new SwiftRegistryError(404, 'Not found');
  }

  /**
   * **400** for a request the registry can't read
   *
   * @param message The message the client shows
   * @returns The error
   */
  static badRequest(message: string): SwiftRegistryError {
    return new SwiftRegistryError(400, message);
  }

  /**
   * **422** for a package the registry does not accept
   *
   * @param message The message the client shows
   * @returns The error
   */
  static rejected(message: string): SwiftRegistryError {
    return new SwiftRegistryError(422, message);
  }

  /**
   * **409** for a version that exists with another content
   *
   * @param message The message the client shows
   * @returns The error
   */
  static conflict(message: string): SwiftRegistryError {
    return new SwiftRegistryError(409, message);
  }
}
