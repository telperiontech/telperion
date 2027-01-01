/**
 * A manifest of a published version, exactly as the archive holds it: clients pin its checksum
 */
export interface SwiftManifest {
  /** `Package.swift`, or that of a tools version, e.g. `Package@swift-5.9.swift` */
  file: string;

  /** The `swift-tools-version` it begins with, e.g. `5.9` */
  toolsVersion: string;

  /** Its text, with no byte added, removed or changed */
  content: string;
}

/**
 * The signature the publisher made of a source archive
 */
export interface SwiftSignature {
  /** Its format, e.g. `cms-1.0.0` */
  format: string;

  /** The signature in Base64 */
  base64: string;
}

/**
 * A published version of a package, as a {@link SwiftPackageStore} keeps it
 */
export interface SwiftVersion {
  /** The package: its scope and name, always in lower case, e.g. `acme.sdk` */
  name: string;

  /** Its version, e.g. `1.2.3` */
  version: string;

  /** Key of the source archive in the registry's `StreamedArtifactStorage` */
  storageKey: string;

  /** The size of the source archive in bytes */
  size: number;

  /** SHA-256 hex digest of the source archive */
  sha256: string;

  /** The signature of the source archive, when it was published with one */
  signature: SwiftSignature | null;

  /** `Package.swift`, and those of tools versions, if any */
  manifests: readonly SwiftManifest[];

  /** What the publisher tells about the version, as JSON: `description`, `author`, `licenseURL`, `repositoryURLs`, … */
  metadata: Readonly<Record<string, unknown>>;

  /**
   * The `repositoryURLs` of the metadata in the one form the registry looks them up in, e.g. `git.example.com/acme/sdk`
   * for `https://git.example.com/acme/sdk.git` and `git@git.example.com:acme/sdk.git`
   */
  repositories: readonly string[];

  /** When the version was published */
  publishedAt: Date;
}

/**
 * Where a registry keeps which versions its packages have, e.g. a Postgres table with the manifests and the metadata
 * as JSON.
 *
 * Published versions are immutable: the registry never changes or removes a version, and `addVersion` must refuse a
 * version that exists (a unique key on name and version) with {@link SwiftVersionExistsError}.
 */
export interface SwiftPackageStore {
  /**
   * @param name The package in lower case, e.g. `acme.sdk`
   * @returns Its versions, the first published first; none for an unknown package
   */
  versions(name: string): Promise<readonly SwiftVersion[]>;

  /**
   * @param name The package in lower case
   * @param version The version
   * @returns The version, or nothing when it was not published
   */
  version(name: string, version: string): Promise<SwiftVersion | null | undefined>;

  /**
   * @param repository The repository of a package in the form of {@link SwiftVersion.repositories}
   * @returns The names of the packages with a version that has it among its `repositories`, each once
   */
  packages(repository: string): Promise<readonly string[]>;

  /**
   * Records a new version
   *
   * @param version The new version
   * @throws {SwiftVersionExistsError} When the version exists
   */
  addVersion(version: SwiftVersion): Promise<void>;
}

/**
 * What {@link SwiftPackageStore.addVersion} throws for a version that exists; the registry answers it with **409**
 */
export class SwiftVersionExistsError extends Error {
  /**
   * @param packageName The package
   * @param version The version
   */
  constructor(
    readonly packageName: string,
    readonly version: string,
  ) {
    super(`${packageName} ${version} already exists; published versions are immutable`);
    this.name = 'SwiftVersionExistsError';
  }
}
