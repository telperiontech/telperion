import type { Logger } from '@nestjs/common';
import { collectBytes } from '@telperion/js-utils/bytes/collect-bytes';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { concurrencyLimit } from '@telperion/js-utils/promise';

import type { ContentDigests } from '../internal/registry/content-digests';
import type { StreamedArtifactStorage } from './artifact-storage';
import { MavenCompleteness } from './maven-completeness';
import { type MavenFile, type MavenPackageStore, type MavenVersion, MavenVersionExistsError } from './maven-package-store';
import type { MavenPath } from './maven-path';
import { MavenRegistryError } from './maven-registry-error';

/** A version that is being uploaded: nobody sees it yet */
interface Publication {
  path: VersionPath;
  files: ReadonlyMap<string, MavenFile>;
  /** When its last file came */
  touchedAt: number;
}

/** The coordinates of a version */
type VersionPath = Pick<MavenPath, 'name' | 'group' | 'artifact'> & { version: string };

/**
 * What a {@link MavenPublications} needs from its registry
 */
export interface MavenPublicationsOptions {
  store: MavenPackageStore;
  artifacts: StreamedArtifactStorage;
  logger: Logger;
  /** The largest POM or module metadata in bytes */
  maxDocumentBytes: number;
  /** After how many milliseconds without a file a publish counts as given up */
  abandonedAfter: number;
}

/**
 * Turns the uploads of a publish, a request per file, into one release. A client uploads the files of a version, each
 * followed by its checksums, and at the end the package's `maven-metadata.xml` with the version in it: only then is
 * the version checked, recorded and visible.
 *
 * Until then it is kept here, in memory: a publish has to reach one replica. While it is under way, another content
 * for one of its files is refused, so that two publishes of one version at the same time never mix. One that was given
 * up (`abandonedAfter`) makes room for the next. Decisions are made one at a time; the uploads themselves are not held up.
 *
 * Internal to this entry point: not exported.
 */
export class MavenPublications {
  readonly #decisions = concurrencyLimit(1);
  readonly #publications = new Map<string, Publication>();

  /**
   * @param options Where the files and versions go
   */
  constructor(private readonly options: MavenPublicationsOptions) {}

  static #key({ name, version }: VersionPath): string {
    return `${name}:${version}`;
  }

  static #same(file: MavenFile, other: MavenFile | undefined): boolean {
    return file.sha512 === other?.sha512;
  }

  /**
   * Takes a file that was stored: as a part of its version's publish, or not at all when it is there already. Removes
   * it from the storage when it is not kept.
   *
   * @param path Its version
   * @param file The file
   * @throws {MavenRegistryError} **409** when the version is published without it, or there is another content of it
   */
  add(path: VersionPath, file: MavenFile): Promise<void> {
    return this.#decide(async () => {
      const published = await this.options.store.version(path.name, path.version);
      const publication = this.#publications.get(MavenPublications.#key(path));
      const existing = published ? published.files.find(({ name }) => name === file.name) : publication?.files.get(file.name);

      if ((published || existing) && !MavenPublications.#same(file, existing)) {
        throw published ? this.#published(path, file.name) : this.#underWay(path, file.name);
      }

      if (!published) {
        // The file that came first stays; the same content again only shows that the publish goes on
        this.#publications.set(MavenPublications.#key(path), {
          path,
          files: new Map([[file.name, file], ...(publication?.files ?? [])]),
          touchedAt: Date.now(),
        });
      }

      await (existing ? this.#remove([file]) : undefined);
    }).catch((error: unknown) => this.#remove([file]).then(() => Promise.reject(error)));
  }

  /**
   * Compares the checksum a client uploads after a file with the file that arrived
   *
   * @param path The file's version
   * @param name The file
   * @param algorithm The checksum's algorithm
   * @param checksum The checksum
   * @throws {MavenRegistryError} **400** when it is another: the file is then uploaded again
   */
  verify(path: VersionPath, name: string, algorithm: keyof ContentDigests, checksum: string): Promise<void> {
    return this.#decide(async () => {
      const key = MavenPublications.#key(path);
      const publication = this.#publications.get(key);
      const uploaded = publication?.files.get(name);
      const file = uploaded ?? (await this.options.store.version(path.name, path.version))?.files.find(entry => entry.name === name);

      if (file?.[algorithm] === checksum) {
        return;
      }

      if (publication && uploaded) {
        this.#publications.set(key, { ...publication, files: new Map([...publication.files].filter(([other]) => other !== name)) });
        await this.#remove([uploaded]);
      }

      throw MavenRegistryError.badRequest(file ? `${name} does not match its ${algorithm} checksum: upload it again` : `${name} has to be uploaded before its checksum`);
    });
  }

  /**
   * Publishes what was uploaded of the versions, each only when it is complete
   *
   * @param path The package
   * @param versions The versions the client takes for published, those of earlier publishes among them
   * @throws {MavenRegistryError} **409** for a version that is incomplete, or exists with other files
   */
  release({ name, group, artifact }: MavenPath, versions: readonly string[]): Promise<void> {
    return this.#decide(async () => {
      const published = new Map((await this.options.store.versions(name)).map(entry => [entry.version, entry]));

      await versions
        .map(version => ({ name, group, artifact, version }))
        .reduce((previous, path) => previous.then(() => this.#release(path, published.get(path.version))), Promise.resolve());
    });
  }

  async #release(path: VersionPath, published: MavenVersion | undefined): Promise<void> {
    const key = MavenPublications.#key(path);
    const { files = new Map<string, MavenFile>() } = this.#publications.get(key) ?? {};
    const { store, artifacts, logger, maxDocumentBytes } = this.options;

    if (published && !files.size) {
      return;
    }

    try {
      if (published) {
        // Another replica was first, or this one could not tell that its record was kept
        const other = [...files.values()].find(file => !MavenPublications.#same(file, published.files.find(({ name }) => name === file.name)));

        await (other ? Promise.reject(this.#published(path, other.name)) : undefined);
      } else {
        await new MavenCompleteness(path, files, ({ storageKey }) =>
          collectBytes(artifacts.createReadStream(storageKey) as AsyncIterable<Uint8Array>, { limit: maxDocumentBytes }),
        ).require();
        await store.addVersion({ name: path.name, version: path.version, files: [...files.values()].sort((a, b) => (a.name < b.name ? -1 : 1)), publishedAt: new Date() });
        logger.log(`Published ${key} (${files.size} files)`);
      }
    } catch (error) {
      // An unexpected error keeps the files: the client sends its last request again
      await (error instanceof MavenRegistryError || error instanceof MavenVersionExistsError ? this.#drop(key) : undefined);

      throw error instanceof MavenVersionExistsError ? MavenRegistryError.conflict(error.message) : error;
    }

    await (published ? this.#drop(key) : void this.#publications.delete(key));
  }

  /** Runs one decision at a time, each after the publishes that were given up are gone */
  #decide(decision: () => Promise<void>): Promise<void> {
    return this.#decisions(async () => {
      const abandoned = [...this.#publications].filter(([, { touchedAt }]) => Date.now() - touchedAt > this.options.abandonedAfter);

      await Promise.all(abandoned.map(([key]) => this.#drop(key)));
      await decision();
    });
  }

  /** Forgets a publication with its files, but for those a version was recorded with */
  async #drop(key: string): Promise<void> {
    const publication = this.#publications.get(key);

    if (publication) {
      const { path, files } = publication;
      const kept = new Set((await this.options.store.version(path.name, path.version))?.files.map(({ storageKey }) => storageKey));

      this.#publications.delete(key);
      await this.#remove([...files.values()].filter(({ storageKey }) => !kept.has(storageKey)));
    }
  }

  /** Removes files nobody needs; one that stays is only logged */
  async #remove(files: readonly MavenFile[]): Promise<void> {
    await Promise.all(
      files.map(({ storageKey }) =>
        this.options.artifacts.delete(storageKey).catch((error: unknown) => this.options.logger.error(`${storageKey} was not removed: ${describeError(error)}`)),
      ),
    );
  }

  #published(path: VersionPath, file: string): MavenRegistryError {
    return MavenRegistryError.conflict(`${MavenPublications.#key(path)} is published and never changes: ${file} is not the published file`);
  }

  #underWay(path: VersionPath, file: string): MavenRegistryError {
    return MavenRegistryError.conflict(`${MavenPublications.#key(path)} is being published with another ${file}: try again later`, {
      'Retry-After': String(Math.ceil(this.options.abandonedAfter / 1000)),
    });
  }
}
