import { type MavenPackageStore, type MavenVersion, MavenVersionExistsError } from '../maven-package-store';

/**
 * #### Memory Maven Package Store
 *
 * A {@link MavenPackageStore} in memory, for tests and local development: the versions are lost when the process ends.
 * Like a real store, it refuses a version that exists.
 *
 * * * *
 * Example:
 * ```typescript
 * import { MemoryArtifactStorage, MemoryMavenPackageStore } from '@telperion/nest-pack/maven-registry/testing';
 *
 * const Registry = createMavenRegistry({ …, store: () => new MemoryMavenPackageStore(), artifacts: () => new MemoryArtifactStorage() });
 * ```
 * * * *
 */
export class MemoryMavenPackageStore implements MavenPackageStore {
  /** Versions by package, the first published first */
  readonly #versions = new Map<string, readonly MavenVersion[]>();

  versions(name: string): Promise<readonly MavenVersion[]> {
    return Promise.resolve(this.#versions.get(name) ?? []);
  }

  version(name: string, version: string): Promise<MavenVersion | undefined> {
    return this.versions(name).then(versions => versions.find(entry => entry.version === version));
  }

  addVersion(version: MavenVersion): Promise<void> {
    return this.version(version.name, version.version).then(existing => {
      if (existing) {
        throw new MavenVersionExistsError(version.name, version.version);
      }
      this.#versions.set(version.name, [...(this.#versions.get(version.name) ?? []), version]);
    });
  }
}
