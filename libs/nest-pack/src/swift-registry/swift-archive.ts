import type { StreamedArtifactStorage } from './artifact-storage';
import type { SwiftManifest } from './swift-package-store';
import { SwiftRegistryError } from './swift-registry-error';
import { SwiftToolsVersion } from './swift-tools-version';
import { ZipArchive, type ZipEntry } from './zip-archive';

/**
 * The source archive of a package, as `swift package archive-source` makes it: one folder with `Package.swift` in it.
 * Checks that it unpacks the same everywhere and nowhere else, and reads its manifests.
 *
 * Internal to this entry point: not exported.
 */
export class SwiftArchive {
  static readonly #MANIFEST = 'Package.swift';
  /** The line a manifest begins with */
  static readonly #TOOLS_VERSION = /^\s*\/\/[ \t]*swift-tools-version[ \t]*:[ \t]*(\d+(?:\.\d+){1,2})[ \t]*(?:;[^\r\n]*)?(?:\r|\n|$)/i;
  static readonly #MAX_MANIFESTS = 32;
  static readonly #MAX_MANIFEST_BYTES = 1024 * 1024;
  static readonly #MAX_LINKS = 1000;
  static readonly #MAX_LINK_BYTES = 1024;
  static readonly #MAX_PATH_LENGTH = 1024;
  static readonly #UNSAFE = /[\\\x00-\x1f\x7f]/;
  /** Up first, if at all, and then only down: on the way down, the folder above a symbolic link is not the one its path names */
  static readonly #LINK = /^(?<up>(?:\.\.(?:\/|$))*)(?<down>(?:(?!\.\.?(?:\/|$))[^/]+(?:\/(?!$)|$))*)$/;

  private constructor(private readonly zip: ZipArchive) {}

  /**
   * @param artifacts Where the archive is
   * @param key Its key
   * @param size Its size in bytes
   * @returns Its manifests, `Package.swift` first
   * @throws {SwiftRegistryError} **422** with what is wrong with the archive
   */
  static async manifests(artifacts: StreamedArtifactStorage, key: string, size: number): Promise<readonly SwiftManifest[]> {
    const archive = new SwiftArchive(await ZipArchive.open(range => artifacts.createRangeReadStream(key, range), size));

    archive.#requirePaths();
    await archive.#requireLinks();

    return archive.#manifests();
  }

  static #refused(reason: string): SwiftRegistryError {
    return SwiftRegistryError.rejected(`The source archive can't be published: ${reason}`);
  }

  static #quoted({ path }: ZipEntry): string {
    return JSON.stringify(path.length > 200 ? `${path.slice(0, 200)}…` : path);
  }

  /** The path as a file system that does not tell upper from lower case compares it */
  static #key(path: string): string {
    return path.normalize('NFC').toLowerCase();
  }

  /** One after the other: an archive can have many */
  static #each<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
    return items.reduce<Promise<R[]>>(async (done, item) => [...(await done), await work(item)], Promise.resolve([]));
  }

  /** Every path is below the one folder, belongs to one entry, and leads through folders only */
  #requirePaths(): void {
    const { entries } = this.zip;
    const [root] = (entries[0]?.path ?? '').split('/');
    const folders = new Map(entries.map(({ path, kind }) => [SwiftArchive.#key(path), kind === 'folder']));
    const refuse = (test: (entry: ZipEntry, segments: string[]) => boolean, reason: string) => {
      const entry = entries.find(candidate => test(candidate, candidate.path.split('/')));

      if (entry) {
        throw SwiftArchive.#refused(`${SwiftArchive.#quoted(entry)} ${reason}`);
      }
    };

    refuse(({ path }, segments) => path.length > SwiftArchive.#MAX_PATH_LENGTH || SwiftArchive.#UNSAFE.test(path) || segments.some(segment => ['', '.', '..'].includes(segment)), 'is not a safe path');
    refuse(({ kind }, segments) => segments[0] !== root || (segments.length === 1 && kind !== 'folder'), 'is not in the one folder an archive has at its top');

    if (folders.size !== entries.length) {
      throw SwiftArchive.#refused('two of its files have the same name, or names that differ only in upper and lower case');
    }
    refuse(({ path }) => SwiftArchive.#parents(SwiftArchive.#key(path)).some(parent => folders.get(parent) === false), 'is inside of something that is no folder');
  }

  /** The folders a path leads through */
  static #parents(path: string): string[] {
    const segments = path.split('/');

    return segments.slice(1).map((_, index) => segments.slice(0, index + 1).join('/'));
  }

  /** Symbolic links, which the frameworks of macOS have, stay within the package */
  async #requireLinks(): Promise<void> {
    const links = this.zip.entries.filter(({ kind }) => kind === 'link');

    if (links.length > SwiftArchive.#MAX_LINKS) {
      throw SwiftArchive.#refused(`it has more than ${SwiftArchive.#MAX_LINKS} symbolic links`);
    }

    await SwiftArchive.#each(links, async link => {
      const target = (await this.zip.read(link, SwiftArchive.#MAX_LINK_BYTES)).toString('utf8');
      const up = SwiftArchive.#LINK.exec(target)?.groups?.['up']?.split('..').length ?? Infinity;
      // The link's folders but for the top one; `split` gives one more than there are
      const depth = link.path.split('/').length - 2;

      if (!target || SwiftArchive.#UNSAFE.test(target) || up - 1 > depth) {
        throw SwiftArchive.#refused(`the symbolic link ${SwiftArchive.#quoted(link)} does not stay within the package`);
      }
    });
  }

  async #manifests(): Promise<readonly SwiftManifest[]> {
    const files = this.zip.entries
      .map(entry => ({ entry, segments: entry.path.split('/') }))
      .filter(({ segments }) => segments.length === 2)
      .map(({ entry, segments }) => ({ entry, file: segments[1] ?? '' }));
    const main = files.filter(({ file }) => file === SwiftArchive.#MANIFEST);
    const versioned = files.filter(({ file }) => SwiftToolsVersion.ofFile(file)).sort((a, b) => (a.file < b.file ? -1 : 1));

    if (!main.length) {
      throw SwiftArchive.#refused('it has no Package.swift');
    }

    if (versioned.length > SwiftArchive.#MAX_MANIFESTS) {
      throw SwiftArchive.#refused(`it has more than ${SwiftArchive.#MAX_MANIFESTS} manifests`);
    }

    if (new Set(versioned.map(({ file }) => SwiftToolsVersion.ofFile(file))).size !== versioned.length) {
      throw SwiftArchive.#refused('two of its manifests are for the same tools version');
    }

    return SwiftArchive.#each([...main, ...versioned], ({ entry, file }) => this.#manifest(entry, file));
  }

  async #manifest(entry: ZipEntry, file: string): Promise<SwiftManifest> {
    if (entry.kind !== 'file') {
      throw SwiftArchive.#refused(`${file} is not a file`);
    }

    const bytes = await this.zip.read(entry, SwiftArchive.#MAX_MANIFEST_BYTES);
    const content = bytes.toString('utf8');
    const toolsVersion = SwiftArchive.#TOOLS_VERSION.exec(content)?.[1];

    // Kept as text, which has to give the same bytes again; databases refuse a NUL in it
    if (!Buffer.from(content).equals(bytes) || content.includes('\0')) {
      throw SwiftArchive.#refused(`${file} is not UTF-8 text`);
    }

    if (!toolsVersion) {
      throw SwiftArchive.#refused(`${file} does not begin with a swift-tools-version, e.g. 5.9`);
    }

    // `swift` asks for a manifest by the version in it and looks for it by its name: no client can resolve the package otherwise
    if ((SwiftToolsVersion.ofFile(file) ?? SwiftToolsVersion.of(toolsVersion)) !== SwiftToolsVersion.of(toolsVersion)) {
      throw SwiftArchive.#refused(`${file} has to begin with the swift-tools-version of its name, not ${toolsVersion}`);
    }

    return { file, toolsVersion, content };
  }
}
