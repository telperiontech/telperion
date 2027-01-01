/**
 * The repositories of packages, by which a client asks for the package of a dependency it has as a URL.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftRepository {
  static readonly #MAX_LENGTH = 2048;
  /** `https://host/path`, `ssh://git@host:22/path` or `git@host:path`; what it is read with does not matter */
  static readonly #URL = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@/?#]*@)?(?<host>[a-z0-9.-]+)(?::\d+(?=\/))?(?::(?!\/\/)|\/)\/*(?<path>[^/:?#\s][^?#\s]*)$/i;

  /**
   * @param url The URL of a repository
   * @returns The same text for every URL of the repository, e.g. `git.example.com/acme/sdk`, or `undefined` for none
   */
  static keyOf(url: string): string | undefined {
    const { host, path } = (url.length <= SwiftRepository.#MAX_LENGTH && SwiftRepository.#URL.exec(url)?.groups) || {};

    return host && path ? `${host}/${path.replace(/\/*$/, '').replace(/\.git$/i, '')}`.toLowerCase() : undefined;
  }
}
