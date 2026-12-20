import { type NpmPackageStore, type NpmVersion, NpmVersionExistsError } from '../npm-package-store';

/**
 * #### Memory Npm Package Store
 *
 * An {@link NpmPackageStore} in memory, for tests and local development: versions and dist-tags are lost when the
 * process ends. Like a real store, it refuses a version that exists.
 *
 * * * *
 * Example:
 * ```typescript
 * import { MemoryArtifactStorage, MemoryNpmPackageStore } from '@telperion/nest-pack/npm-registry/testing';
 *
 * const Registry = createNpmRegistry({ …, store: () => new MemoryNpmPackageStore(), artifacts: () => new MemoryArtifactStorage() });
 * ```
 * * * *
 */
export class MemoryNpmPackageStore implements NpmPackageStore {
  /** Versions by package, the first published first */
  readonly #versions = new Map<string, readonly NpmVersion[]>();
  /** Dist-tags by package */
  readonly #tags = new Map<string, Readonly<Record<string, string>>>();

  versions(name: string): Promise<readonly NpmVersion[]> {
    return Promise.resolve(this.#versions.get(name) ?? []);
  }

  version(name: string, version: string): Promise<NpmVersion | undefined> {
    return this.versions(name).then(versions => versions.find(entry => entry.version === version));
  }

  distTags(name: string): Promise<Readonly<Record<string, string>>> {
    return Promise.resolve(this.#tags.get(name) ?? {});
  }

  addVersion(version: NpmVersion, tags: readonly string[]): Promise<void> {
    return this.version(version.name, version.version).then(existing => {
      if (existing) {
        throw new NpmVersionExistsError(version.name, version.version);
      }
      this.#versions.set(version.name, [...(this.#versions.get(version.name) ?? []), version]);
      this.#tags.set(version.name, { ...this.#tags.get(version.name), ...Object.fromEntries(tags.map(tag => [tag, version.version])) });
    });
  }

  setDistTag(name: string, tag: string, version: string): Promise<void> {
    return Promise.resolve(void this.#tags.set(name, { ...this.#tags.get(name), [tag]: version }));
  }

  removeDistTag(name: string, tag: string): Promise<void> {
    return Promise.resolve(void this.#tags.set(name, Object.fromEntries(Object.entries(this.#tags.get(name) ?? {}).filter(([key]) => key !== tag))));
  }
}
