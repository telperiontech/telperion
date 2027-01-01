
/**
 * A file of a published version, as a {@link MavenPackageStore} keeps it. The registry answers requests for its
 * checksums (`….aar.sha256`) from the digests.
 */
export interface MavenFile {
  /** Its name, e.g. `sdk-1.2.3.aar`, `sdk-1.2.3-sources.jar` or `sdk-1.2.3.pom` */
  name: string;

  /** Its size in bytes */
  size: number;

  /** MD5 hex digest */
  md5: string;

  /** SHA-1 hex digest */
  sha1: string;

  /** SHA-256 hex digest */
  sha256: string;

  /** SHA-512 hex digest */
  sha512: string;

  /** Key of the file in the registry's `StreamedArtifactStorage` */
  storageKey: string;
}

/**
 * A published version of a package, as a {@link MavenPackageStore} keeps it
 */
export interface MavenVersion {
  /** The package: its group and artifact id, e.g. `com.acme:sdk` */
  name: string;

  /** Its version, e.g. `1.2.3` */
  version: string;

  /** All its files, by name */
  files: readonly MavenFile[];

  /** When the version was published */
  publishedAt: Date;
}

/**
 * Where a registry keeps which versions its packages have, e.g. a Postgres table with the files as JSON.
 *
 * Published versions are immutable: the registry never changes or removes a version, and `addVersion` must refuse a
 * version that exists (a unique key on name and version) with {@link MavenVersionExistsError}. The store sees only
 * complete versions.
 */
export interface MavenPackageStore {
  /**
   * @param name The package, e.g. `com.acme:sdk`
   * @returns Its versions, the first published first; none for an unknown package
   */
  versions(name: string): Promise<readonly MavenVersion[]>;

  /**
   * @param name The package
   * @param version The version
   * @returns The version, or nothing when it was not published
   */
  version(name: string, version: string): Promise<MavenVersion | null | undefined>;

  /**
   * Records a new version with its files, all or nothing
   *
   * @param version The new version
   * @throws {MavenVersionExistsError} when the version exists
   */
  addVersion(version: MavenVersion): Promise<void>;
}

/**
 * What {@link MavenPackageStore.addVersion} throws for a version that exists; the registry answers it with **409**
 */
export class MavenVersionExistsError extends Error {
  /**
   * @param name The package
   * @param version The version
   */
  constructor(
    readonly packageName: string,
    readonly version: string,
  ) {
    super(`${packageName}:${version} already exists; published versions are immutable`);
    this.name = 'MavenVersionExistsError';
  }
}
