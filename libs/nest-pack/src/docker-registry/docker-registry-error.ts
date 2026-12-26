/**
 * The error codes of the gate's answers: those of the OCI distribution protocol, and `UNAVAILABLE` and `UNKNOWN` for
 * failures behind the gate
 */
export type DockerRegistryErrorCode =
  | 'BLOB_UNKNOWN'
  | 'DENIED'
  | 'MANIFEST_UNKNOWN'
  | 'NAME_UNKNOWN'
  | 'TOOMANYREQUESTS'
  | 'UNAUTHORIZED'
  | 'UNAVAILABLE'
  | 'UNKNOWN'
  | 'UNSUPPORTED';

/**
 * An answer of the OCI distribution protocol that is not a success: the registry writes it as
 * `{ "errors": [{ "code", "message" }] }` with its `status` and `headers`. Throw it from the callbacks of
 * `createDockerRegistry` (e.g. `authenticate`, to say why a token no longer works); any other error answers **500**.
 */
export class DockerRegistryError extends Error {
  /**
   * @param status The HTTP status, e.g. `404`
   * @param code The protocol's error code
   * @param message The message Docker shows
   * @param headers Headers of the answer, e.g. `Retry-After`
   */
  constructor(
    readonly status: number,
    readonly code: DockerRegistryErrorCode,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'DockerRegistryError';
  }

  /**
   * **401** with the `Basic` challenge that makes Docker send the credentials of `docker login`
   *
   * @param realm The realm of the challenge, e.g. `'acme'`
   * @param message The message Docker shows
   * @returns The error
   */
  static unauthorized(realm: string, message: string): DockerRegistryError {
    return new DockerRegistryError(401, 'UNAUTHORIZED', message, { 'WWW-Authenticate': `Basic realm="${realm}"` });
  }
}
