/**
 * An answer of the Maven registry that is not a success. The registry writes the message as plain text and, as
 * Gradle and Maven show only that, as the reason phrase of the status. Throw it from the callbacks of
 * `createMavenRegistry` (e.g. `authenticate`) to answer with a status of your own; any other error answers **500**.
 */
export class MavenRegistryError extends Error {
  /**
   * @param status The HTTP status, e.g. `404`
   * @param message The message Gradle and Maven show
   * @param headers Headers of the answer, e.g. `Retry-After`
   */
  constructor(
    readonly status: number,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'MavenRegistryError';
  }

  /**
   * **401** with the `Basic` challenge that makes Gradle and Maven send their credentials
   *
   * @param realm The realm of the challenge, e.g. `'acme'`
   * @param message The message Gradle and Maven show
   * @returns The error
   */
  static unauthorized(realm: string, message: string): MavenRegistryError {
    return new MavenRegistryError(401, message, { 'WWW-Authenticate': `Basic realm="${realm}"` });
  }

  /**
   * **404**, in the same words for what does not exist and for packages a reader may not read, so their existence is
   * not revealed
   *
   * @returns The error
   */
  static notFound(): MavenRegistryError {
    return new MavenRegistryError(404, 'Not found');
  }

  /**
   * **400** for an upload the registry does not accept
   *
   * @param message The message Gradle and Maven show
   * @returns The error
   */
  static badRequest(message: string): MavenRegistryError {
    return new MavenRegistryError(400, message);
  }

  /**
   * **409** for an upload that does not fit what is there: another content of a published file, an incomplete version
   *
   * @param message The message Gradle and Maven show
   * @param headers Headers of the answer, e.g. `Retry-After`
   * @returns The error
   */
  static conflict(message: string, headers: Readonly<Record<string, string>> = {}): MavenRegistryError {
    return new MavenRegistryError(409, message, headers);
  }
}
