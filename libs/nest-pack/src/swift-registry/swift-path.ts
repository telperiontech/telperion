import { SwiftScopes } from './swift-scopes';

/** What a path can stand for */
export type SwiftPathKind = 'login' | 'identifiers' | 'versions' | 'version' | 'manifest' | 'archive';

/**
 * What a path of a Swift package registry stands for. Only a path exactly as the protocol writes it has a meaning;
 * any other (`..`, encoded characters, a version that is none) has none. Scopes and names are the same in upper and
 * lower case, so they are read in lower case.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftPath {
  /** Semantic Versioning 2.0.0 */
  static readonly #VERSION =
    /^(?=.{1,128}$)(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

  /** An end of a version that its paths could not be told apart with */
  static readonly #AMBIGUOUS = /\.(?:zip|json)$/i;

  static readonly #PACKAGE = `(?<scope>${SwiftScopes.SCOPE.source})/(?<name>[A-Za-z0-9](?:[A-Za-z0-9]|[-_](?=[A-Za-z0-9])){0,99})`;

  /** The first that matches counts */
  static readonly #FORMS: readonly (readonly [SwiftPathKind, RegExp])[] = [
    ['login', /^login$/],
    ['identifiers', /^identifiers$/],
    ['versions', new RegExp(`^${SwiftPath.#PACKAGE}(?:\\.json)?$`)],
    ['manifest', new RegExp(`^${SwiftPath.#PACKAGE}/(?<version>[^/]+)/Package\\.swift$`)],
    ['archive', new RegExp(`^${SwiftPath.#PACKAGE}/(?<version>[^/]+)\\.zip$`)],
    ['version', new RegExp(`^${SwiftPath.#PACKAGE}/(?<version>[^/]+?)(?:\\.json)?$`)],
  ];

  /**
   * @param kind What it stands for
   * @param name The package in lower case, e.g. `acme.sdk`; empty when it is not about one
   * @param version The version; empty when it is not about one
   */
  private constructor(
    readonly kind: SwiftPathKind,
    readonly name: string,
    readonly version: string,
  ) {}

  /** The package's part of the archive's file name: `sdk` */
  get artifact(): string {
    return this.name.slice(this.name.indexOf('.') + 1);
  }

  /** The path of the version, e.g. `acme/sdk/1.2.3` */
  get folder(): string {
    return `${this.name.replace('.', '/')}/${this.version}`;
  }

  /**
   * @param path A path relative to the registry's base URL, as the client sent it
   * @returns What it stands for, or `undefined` for a path without a meaning
   */
  static parse(path: string): SwiftPath | undefined {
    const [kind, groups] = SwiftPath.#FORMS.map(([form, pattern]) => [form, pattern.exec(path)] as const).find(([, match]) => match) ?? [];
    const { scope, name, version } = groups?.groups ?? {};
    const valid = version === undefined || (SwiftPath.#VERSION.test(version) && !SwiftPath.#AMBIGUOUS.test(version));

    return kind && valid ? new SwiftPath(kind, scope && name ? `${scope}.${name}`.toLowerCase() : '', version ?? '') : undefined;
  }
}
