/**
 * A published version of a package, as an {@link NpmPackageStore} keeps it
 */
export interface NpmVersion {
  /** The package, e.g. `@acme/sdk` */
  name: string;

  /** Its semver version, e.g. `1.2.3` */
  version: string;

  /** The version's `package.json` as `npm publish` sent it, without `dist` (the registry adds that when serving) */
  manifest: Record<string, unknown>;

  /** sha1 hex digest of the tarball (`dist.shasum`) */
  shasum: string;

  /** Subresource Integrity of the tarball (`dist.integrity`): `sha512-<base64>` */
  integrity: string;

  /** Size of the tarball in bytes */
  size: number;

  /** Key of the tarball in the registry's {@link ArtifactStorage} */
  storageKey: string;

  /** When the version was published */
  publishedAt: Date;
}

/**
 * Where a registry keeps the metadata of its packages: their versions and dist-tags, e.g. two Postgres tables.
 *
 * Published versions are immutable: the registry never changes or removes a version, and `addVersion` must refuse a
 * version that exists (a unique key on name and version) with {@link NpmVersionExistsError}.
 */
export interface NpmPackageStore {
  /**
   * @param name The package
   * @returns Its versions, the first published first; none for an unknown package
   */
  versions(name: string): Promise<readonly NpmVersion[]>;

  /**
   * @param name The package
   * @param version The version
   * @returns The version, or nothing when it was not published
   */
  version(name: string, version: string): Promise<NpmVersion | null | undefined>;

  /**
   * @param name The package
   * @returns Its dist-tags: tag → version
   */
  distTags(name: string): Promise<Readonly<Record<string, string>>>;

  /**
   * Records a new version and points its dist-tags at it, all or nothing (in one transaction)
   *
   * @param version The new version
   * @param tags The dist-tags that point at it from now on, e.g. `['latest']`
   * @throws {NpmVersionExistsError} when the version exists
   */
  addVersion(version: NpmVersion, tags: readonly string[]): Promise<void>;

  /**
   * Points a dist-tag at a version that exists, adding or moving the tag
   *
   * @param name The package
   * @param tag The tag, e.g. `next`
   * @param version The version
   */
  setDistTag(name: string, tag: string, version: string): Promise<void>;

  /**
   * Removes a dist-tag; resolves when it does not exist
   *
   * @param name The package
   * @param tag The tag
   */
  removeDistTag(name: string, tag: string): Promise<void>;
}

/**
 * What {@link NpmPackageStore.addVersion} throws for a version that exists; the registry answers it with **409**
 */
export class NpmVersionExistsError extends Error {
  /**
   * @param name The package
   * @param version The version
   */
  constructor(
    readonly packageName: string,
    readonly version: string,
  ) {
    super(`${packageName}@${version} already exists; published versions are immutable`);
    this.name = 'NpmVersionExistsError';
  }
}
