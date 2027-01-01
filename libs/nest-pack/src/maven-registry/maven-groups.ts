/**
 * The groups a registry serves, each with its subgroups.
 *
 * Internal to this entry point: not exported.
 */
export class MavenGroups {
  static readonly #GROUP = /^[A-Za-z0-9_][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_][A-Za-z0-9_-]*)*$/;

  /**
   * @param groups The groups, e.g. `['com.acme']`
   */
  constructor(readonly groups: readonly string[]) {
    if (!groups.length || !groups.every(group => MavenGroups.#GROUP.test(group))) {
      throw new Error(`createMavenRegistry needs groups such as 'com.acme' (got ${JSON.stringify(groups)})`);
    }
  }

  /**
   * @param group A group id
   * @returns Whether it is one of the groups, or a subgroup such as `com.acme.android`
   */
  accepts(group: string): boolean {
    return this.groups.some(accepted => `${group}.`.startsWith(`${accepted}.`));
  }
}
