import { type SwiftPackageStore, type SwiftVersion, SwiftVersionExistsError } from '../swift-package-store';

/**
 * #### Memory Swift Package Store
 *
 * A {@link SwiftPackageStore} in memory, for tests and local development: the versions are lost when the process ends.
 * Like a real store, it refuses a version that exists.
 *
 * * * *
 * Example:
 * ```typescript
 * import { MemoryArtifactStorage, MemorySwiftPackageStore } from '@telperion/nest-pack/swift-registry/testing';
 *
 * const Registry = createSwiftRegistry({ …, store: () => new MemorySwiftPackageStore(), artifacts: () => new MemoryArtifactStorage() });
 * ```
 * * * *
 */
export class MemorySwiftPackageStore implements SwiftPackageStore {
  /** Versions by package, the first published first */
  readonly #versions = new Map<string, readonly SwiftVersion[]>();

  versions(name: string): Promise<readonly SwiftVersion[]> {
    return Promise.resolve(this.#versions.get(name) ?? []);
  }

  version(name: string, version: string): Promise<SwiftVersion | undefined> {
    return this.versions(name).then(versions => versions.find(entry => entry.version === version));
  }

  packages(repository: string): Promise<readonly string[]> {
    return Promise.resolve([...this.#versions].filter(([, versions]) => versions.some(({ repositories }) => repositories.includes(repository))).map(([name]) => name));
  }

  addVersion(version: SwiftVersion): Promise<void> {
    return this.version(version.name, version.version).then(existing => {
      if (existing) {
        throw new SwiftVersionExistsError(version.name, version.version);
      }
      this.#versions.set(version.name, [...(this.#versions.get(version.name) ?? []), version]);
    });
  }
}
