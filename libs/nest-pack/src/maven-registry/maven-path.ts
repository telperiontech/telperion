import { type ContentDigests, ContentMeter } from '../internal/registry/content-digests';

/**
 * What a path of a Maven repository stands for: the `maven-metadata.xml` of a package, a file of a version, or the
 * checksum of either. Only the canonical path of something has a meaning; any other (`..`, encoded separators, dots
 * in a group's folder, a file name of another version) has none.
 *
 * Internal to this entry point: not exported.
 */
export class MavenPath {
  /** The file that lists a package's versions */
  static readonly METADATA = 'maven-metadata.xml';

  /** A folder or file name: no dot at its end and no two in a row, and short enough for any file system */
  static readonly #SEGMENT = /^(?=.{1,160}$)[A-Za-z0-9_](?:[A-Za-z0-9_+-]|\.(?![.]|$))*$/;

  /** What follows `<artifact>-<version>` in a file's name: a classifier, if any, and extensions, which begin with a letter */
  static readonly #SUFFIX = /^(?:-[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*)?(?:\.[A-Za-z][A-Za-z0-9_-]*)+$/;

  /** The suffix of a checksum file */
  static readonly #CHECKSUM = new RegExp(`\\.(${ContentMeter.ALGORITHMS.join('|')})$`);

  /** `1.0-SNAPSHOT`, and the timestamped `1.0-20270101.120000-1` a client makes of it */
  static readonly #SNAPSHOT = /-SNAPSHOT$|-\d{8}\.\d{6}-\d+$/i;

  /**
   * @param group The group id, e.g. `com.acme`
   * @param artifact The artifact id, e.g. `sdk`
   * @param version The version; `undefined` for the metadata of the package
   * @param file The file, e.g. `sdk-1.2.3.aar`, also when the path is that of its checksum
   * @param checksum The algorithm, when the path is that of a checksum
   */
  private constructor(
    readonly group: string,
    readonly artifact: string,
    readonly version: string | undefined,
    readonly file: string,
    readonly checksum: keyof ContentDigests | undefined,
  ) {}

  /** The package: `com.acme:sdk` */
  get name(): string {
    return `${this.group}:${this.artifact}`;
  }

  /**
   * @param path A path relative to the registry's base URL, as the client sent it
   * @returns What it stands for, or `undefined` for a path without a meaning
   */
  static parse(path: string): MavenPath | undefined {
    // Split before decoding: an encoded slash does not separate
    const segments = path.split('/').map(MavenPath.#decode);
    const last = segments.at(-1) ?? '';
    const checksum = MavenPath.#CHECKSUM.exec(last)?.[1] as keyof ContentDigests | undefined;
    const file = checksum ? last.slice(0, -checksum.length - 1) : last;
    const versioned = file !== MavenPath.METADATA;
    const folders = segments.slice(0, -1);
    const version = versioned ? folders.at(-1) : undefined;
    const [artifact = '', ...group] = folders.slice(0, versioned ? -1 : undefined).reverse();
    // The files of a snapshot have a timestamp in the place of `SNAPSHOT`
    const prefix = `${artifact}-${version?.replace(/-SNAPSHOT$/i, '')}`;
    const valid =
      segments.every(segment => MavenPath.#SEGMENT.test(segment)) &&
      group.length > 0 &&
      group.every(segment => !segment.includes('.')) &&
      (!versioned || MavenPath.#belongs(file, prefix));

    return valid ? new MavenPath(group.reverse().join('.'), artifact, version, file, checksum) : undefined;
  }

  /**
   * @param version A version
   * @returns Whether it is a snapshot, whose content changes
   */
  static isSnapshot(version: string): boolean {
    return MavenPath.#SNAPSHOT.test(version);
  }

  /** The segment with its escapes decoded; `''`, which is no segment, when they are malformed */
  static #decode(this: void, segment: string): string {
    try {
      return decodeURIComponent(segment);
    } catch {
      return '';
    }
  }

  /** Whether a file is one of the version, and not the checksum of a checksum */
  static #belongs(file: string, prefix: string): boolean {
    return file.startsWith(prefix) && MavenPath.#SUFFIX.test(file.slice(prefix.length)) && !MavenPath.#CHECKSUM.test(file);
  }
}
