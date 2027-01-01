import type { MavenFile } from './maven-package-store';
import type { MavenPath } from './maven-path';
import { MavenRegistryError } from './maven-registry-error';
import { MavenXml } from './maven-xml';

/** The parts of a Gradle module metadata document that are read here */
interface GradleModule {
  component?: { url?: unknown; group?: unknown; module?: unknown; version?: unknown };
  variants?: readonly { files?: readonly GradleFile[] }[];
}

/** A file a Gradle module metadata document leads to */
interface GradleFile {
  url?: unknown;
  size?: unknown;
  md5?: unknown;
  sha1?: unknown;
  sha256?: unknown;
  sha512?: unknown;
}

/**
 * Whether what was uploaded is a whole version: a POM of these very coordinates, and every file the POM, the Gradle
 * module metadata and the signatures lead to.
 *
 * Internal to this entry point: not exported.
 */
export class MavenCompleteness {
  /** What Gradle writes into the POM of a version that has module metadata, which clients then look for */
  static readonly #GRADLE_MARKER = 'published-with-gradle-metadata';

  /** The packagings whose file is certain; others have an extension of their own, or none */
  static readonly #PACKAGED: ReadonlySet<string> = new Set(['jar', 'aar']);

  readonly #prefix: string;

  /**
   * @param path The version
   * @param files What was uploaded for it, by name
   * @param read Reads one of the files, at most as large as a document may be
   */
  constructor(
    private readonly path: Pick<MavenPath, 'group' | 'artifact'> & { version: string },
    private readonly files: ReadonlyMap<string, MavenFile>,
    private readonly read: (file: MavenFile) => Promise<Uint8Array>,
  ) {
    this.#prefix = `${path.artifact}-${path.version}`;
  }

  /**
   * @throws {MavenRegistryError} **409** for a version that lacks a file, **400** for a document that is wrong
   */
  async require(): Promise<void> {
    const pom = await this.read(this.#file(`${this.#prefix}.pom`));
    const packaging = this.#packagingOf(pom);
    const name = `${this.#prefix}.module`;
    const expected = this.files.has(name) || Buffer.from(pom).includes(MavenCompleteness.#GRADLE_MARKER);

    await (expected ? this.read(this.#file(name)).then(content => this.#requireModule(name, content)) : this.#requirePackage(packaging));

    [...this.files.keys()].flatMap(file => /^(.+)\.(?:asc|sig)$/.exec(file)?.[1] ?? []).forEach(signed => this.#file(signed));
  }

  /** A file that has to be there */
  #file(name: string): MavenFile {
    const file = this.files.get(name);

    if (!file) {
      throw MavenRegistryError.conflict(`${this.#prefix} is incomplete: ${name} was not uploaded`);
    }

    return file;
  }

  /** The packaging of the POM, which has to be the version's; its group and version may be those of its parent */
  #packagingOf(content: Uint8Array): string {
    const name = `${this.#prefix}.pom`;
    const pom = MavenXml.parse(content, name);
    const own = (field: string) => pom.find(field)?.text;
    const inherited = (field: string) => own(field) ?? pom.find('parent', field)?.text;
    const { group, artifact, version } = this.path;

    if (pom.name !== 'project' || inherited('groupId') !== group || own('artifactId') !== artifact || inherited('version') !== version) {
      throw MavenRegistryError.badRequest(`${name} is not the POM of ${group}:${artifact}:${version}`);
    }

    return own('packaging') ?? 'jar';
  }

  #requirePackage(packaging: string): void {
    [packaging].filter(extension => MavenCompleteness.#PACKAGED.has(extension)).forEach(extension => this.#file(`${this.#prefix}.${extension}`));
  }

  /** Every file the module metadata leads a client to is there, with the size and digests it tells */
  #requireModule(name: string, content: Uint8Array): void {
    const { component, variants } = MavenCompleteness.#module(name, content);
    const { group, artifact, version } = this.path;

    // A `url` says that the component is described elsewhere: a platform's module of a Kotlin Multiplatform library
    if (component?.url === undefined && (component?.group !== group || component.module !== artifact || component.version !== version)) {
      throw MavenRegistryError.badRequest(`${name} is not the module metadata of ${group}:${artifact}:${version}`);
    }

    (variants ?? [])
      .flatMap(({ files }) => files ?? [])
      .forEach(listed => {
        const file = this.#file(String(listed.url));

        if ((['size', 'md5', 'sha1', 'sha256', 'sha512'] as const).some(field => listed[field] !== undefined && listed[field] !== file[field])) {
          throw MavenRegistryError.conflict(`${file.name} is not the file ${name} describes`);
        }
      });
  }

  static #module(name: string, content: Uint8Array): GradleModule {
    try {
      const module = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(content)) as GradleModule;
      const variants = module.variants?.map(variant => ({ files: variant.files?.map(file => ({ ...file })) }));

      return { component: module.component, variants };
    } catch {
      throw MavenRegistryError.badRequest(`${name} is not Gradle module metadata`);
    }
  }
}
