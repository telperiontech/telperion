/**
 * The scopes a registry serves.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftScopes {
  /** Letters and digits, with single hyphens between them, as the registry protocol has it */
  static readonly SCOPE = /[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}/;
  static readonly #SCOPE = new RegExp(`^${SwiftScopes.SCOPE.source}$`);

  readonly #scopes: ReadonlySet<string>;

  /**
   * @param scopes The scopes, e.g. `['acme']`
   */
  constructor(readonly scopes: readonly string[]) {
    if (!scopes.length || !scopes.every(scope => SwiftScopes.#SCOPE.test(scope))) {
      throw new Error(`createSwiftRegistry needs scopes such as 'acme' (got ${JSON.stringify(scopes)})`);
    }
    this.#scopes = new Set(scopes.map(scope => scope.toLowerCase()));
  }

  /**
   * @param name A package in lower case, e.g. `acme.sdk`
   * @returns Whether it is in one of the scopes
   */
  accept(name: string): boolean {
    return this.#scopes.has(name.slice(0, name.indexOf('.')));
  }
}
