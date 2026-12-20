/**
 * The names a registry accepts: packages of its scopes, semver versions, dist-tags and tarball file names.
 *
 * Internal to this entry point: not exported.
 */
export class NpmNames {
  /** semver 2.0.0 (https://semver.org/#is-there-a-suggested-regular-expression-regex-to-check-a-semver-string) */
  static readonly #SEMVER =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

  static readonly #DIST_TAG = /^[a-zA-Z][a-zA-Z0-9._-]{0,63}$/;

  /** A scope as npm writes it: `@` and a lower-case name */
  static readonly #SCOPE = /^@[a-z0-9][a-z0-9._-]*$/;

  /** Packages of the accepted scopes */
  readonly #package: RegExp;

  /**
   * @param scopes The accepted scopes, e.g. `['@acme']`
   */
  constructor(readonly scopes: readonly string[]) {
    const invalid = scopes.filter(scope => !NpmNames.#SCOPE.test(scope));

    if (!scopes.length || invalid.length) {
      throw new Error(`createNpmRegistry needs scopes such as '@acme' (got ${JSON.stringify(scopes)})`);
    }

    this.#package = new RegExp(`^(?:${scopes.map(scope => scope.replace(/\./g, '\\.')).join('|')})/[a-z0-9][a-z0-9._-]*$`);
  }

  /**
   * @param version A version
   * @returns Whether it is a semver version (at most 256 characters)
   */
  static isVersion(version: string): boolean {
    return version.length <= 256 && NpmNames.#SEMVER.test(version);
  }

  /**
   * @param tag A dist-tag
   * @returns Whether npm accepts it as a dist-tag: a letter first, and not a version
   */
  static isDistTag(tag: string): boolean {
    return NpmNames.#DIST_TAG.test(tag) && !NpmNames.isVersion(tag);
  }

  /**
   * npm names a tarball `<unscoped name>-<version>.tgz`
   *
   * @param name The package, e.g. `@acme/sdk`
   * @param version The version, e.g. `1.2.3`
   * @returns Its tarball's file name, e.g. `sdk-1.2.3.tgz`
   */
  static tarball(name: string, version: string): string {
    return `${NpmNames.#prefix(name)}${version}.tgz`;
  }

  /**
   * @param name The package
   * @param filename A tarball file name
   * @returns The version the file name stands for, or `undefined` when it names no valid version of the package
   */
  static versionOf(name: string, filename: string): string | undefined {
    const prefix = NpmNames.#prefix(name);
    const version = filename.startsWith(prefix) && filename.endsWith('.tgz') ? filename.slice(prefix.length, -4) : '';

    return NpmNames.isVersion(version) ? version : undefined;
  }

  /** `@acme/sdk` → `sdk-` */
  static #prefix(name: string): string {
    return `${name.slice(name.indexOf('/') + 1)}-`;
  }

  /**
   * @param name A package name
   * @returns Whether it is a package of an accepted scope
   */
  accepts(name: string): boolean {
    return this.#package.test(name);
  }
}
