import { randomUUID } from 'node:crypto';

import { type INestApplicationContext, Injectable, type InjectionToken, Logger } from '@nestjs/common';
import { ByteLimitError, collectBytes } from '@telperion/js-utils/bytes/collect-bytes';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { StreamedArtifactStorage } from './artifact-storage';
import type { MavenRegistryMiddleware, MavenRegistryOptions, MavenRegistryType, MavenUnauthorizedMessages } from './maven-registry-options';
import { configured } from '../internal/configured';
import { injectDependencies } from '../internal/inject-dependencies';
import { describeRequestError } from '../internal/registry/describe-request-error';
import { RegistryAddress } from '../internal/registry/registry-address';
import { RegistryDownload } from '../internal/registry/registry-download';
import { type RegistryPrincipal, RegistryPublisher } from '../internal/registry/registry-publisher';
import { RegistrySignIn } from '../internal/registry/registry-sign-in';
import { RegistryUpload } from '../internal/registry/registry-upload';
import { MavenGroups } from './maven-groups';
import { MavenMetadata } from './maven-metadata';
import type { MavenPackageStore } from './maven-package-store';
import { MavenPath } from './maven-path';
import { MavenPublications } from './maven-publications';
import { MavenRegistryError } from './maven-registry-error';
import { MavenResource } from './maven-resource';

/**
 * A request of someone who signed in
 */
interface MavenCall<Reader> {
  request: Request;
  response: Response;
  principal: RegistryPrincipal<Reader>;
  /** What the path stands for, if anything */
  path: MavenPath | undefined;
}

/**
 * #### Create Maven Registry
 *
 * Creates a self-hosted Maven repository for a product's private packages, e.g. a commercial Android SDK that customers
 * add to Gradle with a token as the password. The counterpart of `createNpmRegistry` for AARs and JARs.
 *
 * The registry answers every request for its URL's host and path, and passes every other request through to the app, so
 * it serves a host of its own (`maven.example.com`) next to the API. Mount it with `app.use()` (or `handlers` of
 * `bootstrapService`) before the app's body parsers: it reads its own uploads. `GET` and `HEAD` read
 * `maven-metadata.xml` and the files of a version (POM, Gradle module metadata, AAR, JAR, sources, signatures), with
 * the checksums of each; ranges and conditional requests are answered as Gradle and Maven send them. `PUT` publishes,
 * with Gradle's `maven-publish` or `mvn deploy`.
 *
 * - Only packages of the `groups` are served. Only the `publishToken` publishes; `authenticate` decides which other
 *   tokens read, and `canRead` which packages each reader reads (others are not found). Failed sign-ins are limited
 *   per IP (`lockout`).
 * - A version is visible once it is complete: the client ends a publish with `maven-metadata.xml`, and then every file
 *   its POM and module metadata lead to has to be there.
 * - A published version never changes: the same files again are fine, any other answers **409**. Snapshots, whose
 *   content changes, are refused.
 * - `maven-metadata.xml` is written from the recorded versions, so publishes at the same time don't lose a version.
 * - Files are streamed in both directions, never held in memory.
 *
 * The product keeps what is its own behind the options, as for `createNpmRegistry`; the callbacks receive the `inject`
 * providers. Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createMavenRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/maven-registry';
 *
 * export const MavenRegistry = createMavenRegistry({
 *   inject: [ConfigService, CustomerTokens, TypeOrmMavenStore],
 *   url: (config: ConfigService) => config.getOrThrow('MAVEN_PUBLIC_URL'), // https://maven.example.com/
 *   groups: ['com.acme'],
 *   publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
 *   authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
 *   canRead: (customer, name) => customer.packages.includes(name), // com.acme:sdk
 *   store: (_config, _tokens, store: TypeOrmMavenStore) => store,
 *   artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
 *   downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
 *   realm: 'acme',
 * });
 *
 * @Module({ providers: [CustomerTokens, TypeOrmMavenStore, MavenRegistry] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [MavenRegistry] });
 * ```
 * * * *
 * @param options The registry's URL and groups, and the product's tokens and storage
 * @returns An injectable middleware class with `handler()`
 */
export function createMavenRegistry<Reader, const Tokens extends readonly InjectionToken[] = []>(options: MavenRegistryOptions<Reader, Tokens>): MavenRegistryType {
  const { inject = [], canRead = () => true, downloaded = () => undefined } = options;
  const groups = new MavenGroups(options.groups);

  @Injectable()
  class MavenRegistry implements MavenRegistryMiddleware {
    private static readonly logger = new Logger('MavenRegistry');
    /** The largest POM, module metadata or `maven-metadata.xml`, which are read as a whole */
    private static readonly MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
    /** The largest checksum file */
    private static readonly MAX_CHECKSUM_BYTES = 1024;
    private static readonly DOCUMENT = /\.(?:pom|module)$/;
    /** The files whose downloads are not recorded */
    private static readonly UNRECORDED = /\.(?:pom|module|asc|sig)$/;

    private readonly dependencies: InjectedDependencies<Tokens>;
    private readonly address: RegistryAddress;
    private readonly store: MavenPackageStore;
    private readonly artifacts: StreamedArtifactStorage;
    private readonly maxFileBytes: number;
    private readonly signIn: RegistrySignIn<RegistryPrincipal<Reader>>;
    private readonly publications: MavenPublications;

    private readonly answers: Readonly<Record<string, (call: MavenCall<Reader>) => Promise<void>>> = {
      GET: call => this.read(call),
      HEAD: call => this.read(call),
      PUT: call => this.upload(call),
    };

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;

      const publisher = new RegistryPublisher(options.publishToken(...this.dependencies));
      const realm = configured(options.realm ?? 'maven', ...this.dependencies);
      const messages = { ...createMavenRegistry.UNAUTHORIZED, ...configured(options.unauthorized ?? {}, ...this.dependencies) };

      this.address = new RegistryAddress(options.url(...this.dependencies));
      this.store = options.store(...this.dependencies);
      this.artifacts = options.artifacts(...this.dependencies);
      this.maxFileBytes = configured(options.maxFileBytes ?? createMavenRegistry.MAX_FILE_BYTES, ...this.dependencies);
      this.publications = new MavenPublications({
        store: this.store,
        artifacts: this.artifacts,
        logger: MavenRegistry.logger,
        maxDocumentBytes: MavenRegistry.MAX_DOCUMENT_BYTES,
        abandonedAfter: configured(options.abandonedAfter ?? createMavenRegistry.ABANDONED_AFTER, ...this.dependencies),
      });
      this.signIn = new RegistrySignIn<RegistryPrincipal<Reader>>({
        lockout: configured(options.lockout ?? {}, ...this.dependencies),
        authenticate: publisher.or((credential, client) => options.authenticate(credential, client, ...this.dependencies)),
        refusals: {
          locked: retryAfter => new MavenRegistryError(429, 'Too many failed authentication attempts', { 'Retry-After': String(retryAfter) }),
          missing: () => MavenRegistryError.unauthorized(realm, messages.missing),
          invalid: () => MavenRegistryError.unauthorized(realm, messages.invalid),
        },
      });
    }

    static handler(app: INestApplicationContext): RequestHandler {
      const registry = app.get(MavenRegistry);

      return (request, response, next) => registry.use(request, response, next);
    }

    /** The answer of an error: a registry error as it is, a body that is too large **413**, anything else **500** (logged) */
    private static answerOf(request: Request, error: unknown): MavenRegistryError {
      if (error instanceof MavenRegistryError) {
        return error;
      }

      if (error instanceof ByteLimitError) {
        return new MavenRegistryError(413, `The file is larger than ${error.limit} bytes`);
      }
      MavenRegistry.logger.error(`${request.method} ${request.path} failed: ${describeRequestError(request, error)}`);

      return new MavenRegistryError(500, 'Internal registry error');
    }

    /** Whether the client is gone: in the middle of its upload, or of the answer */
    private static clientLeft(request: Request, response: Response, error: unknown): boolean {
      return (request.destroyed && !request.complete) || (response.headersSent && (error as { code?: string }).code === 'ERR_STREAM_PREMATURE_CLOSE');
    }

    /** Answers an error, or ends the connection when the answer has started; a client that left needs neither */
    private static fail(request: Request, response: Response, error: unknown): void {
      if (MavenRegistry.clientLeft(request, response, error)) {
        response.destroy();

        return;
      }

      if (response.headersSent) {
        MavenRegistry.logger.error(`${request.method} ${request.path} failed after the answer started: ${describeRequestError(request, error)}`);
        response.destroy();

        return;
      }

      const { status, message, headers } = MavenRegistry.answerOf(request, error);

      // Gradle and Maven read the answer only once their upload is sent: its rest goes nowhere (Node ends it with its `requestTimeout`)
      request.resume();
      // Gradle and Maven show the reason phrase and not the body
      response.statusMessage = message.replace(/[^\x20-\x7e]/g, '?');
      response.status(status).set({ ...headers, 'Cache-Control': 'private, no-store' }).type('text/plain').send(message);
    }

    checkWritable(): Promise<void> {
      return this.artifacts.checkWritable();
    }

    use(request: Request, response: Response, next: NextFunction): void {
      const path = this.address.pathOf(request);

      if (path === undefined) {
        next();

        return;
      }
      this.answer(request, response, path).catch((error: unknown) => MavenRegistry.fail(request, response, error));
    }

    /** Signs the client in, then answers: nobody learns without a token what there is */
    private async answer(request: Request, response: Response, path: string): Promise<void> {
      const principal = await this.signIn.authenticate(request);
      const answer = this.answers[request.method];

      if (!answer) {
        throw new MavenRegistryError(405, 'Method not allowed', { Allow: Object.keys(this.answers).join(', ') });
      }
      await answer({ request, response, principal, path: MavenPath.parse(path) });
    }

    private async read({ request, response, principal, path }: MavenCall<Reader>): Promise<void> {
      const readable = path && groups.accepts(path.group) && (principal.kind === 'publisher' || (await canRead(principal.reader, path.name, ...this.dependencies)));
      const resource = readable ? await (path.version === undefined ? this.metadata(path) : this.file(path, path.version)) : undefined;

      if (!path || !resource) {
        throw MavenRegistryError.notFound();
      }

      await this.record(request, principal, path);
      await RegistryDownload.send(request, response, path.checksum ? resource.checksum(path.checksum) : resource);
    }

    /** The `maven-metadata.xml` of a package, unless it has no version */
    private async metadata(path: MavenPath): Promise<MavenResource | undefined> {
      const versions = await this.store.versions(path.name);
      const latest = versions.at(-1);

      return latest && MavenResource.text(MavenMetadata.render(path, versions), 'application/xml', latest.publishedAt);
    }

    private async file(path: MavenPath, version: string): Promise<MavenResource | undefined> {
      const published = await this.store.version(path.name, version);
      const file = published?.files.find(({ name }) => name === path.file);
      const available = file && (await this.artifacts.exists(file.storageKey));

      if (file && !available) {
        MavenRegistry.logger.error(`${file.storageKey} of ${path.name}:${version} is missing from storage`);
      }

      return published && available ? MavenResource.stored(file, published.publishedAt, this.artifacts) : undefined;
    }

    /** Tells the product about a download, once per file: not when a client asks about it, or goes on with the rest */
    private async record(request: Request, principal: RegistryPrincipal<Reader>, { name, version, file, checksum }: MavenPath): Promise<void> {
      const resumed = /^bytes=(?!0-)/.test(request.get('range') ?? '');

      if (principal.kind === 'publisher' || version === undefined || checksum || request.method !== 'GET' || resumed || MavenRegistry.UNRECORDED.test(file)) {
        return;
      }

      await Promise.resolve({ name, version, file, reader: principal.reader, ...RegistrySignIn.clientOf(request) })
        .then(download => downloaded(download, ...this.dependencies))
        .catch((error: unknown) => MavenRegistry.logger.error(`The download of ${file} was not recorded: ${describeRequestError(request, error)}`));
    }

    private async upload({ request, response, principal, path }: MavenCall<Reader>): Promise<void> {
      if (principal.kind !== 'publisher') {
        throw new MavenRegistryError(403, 'This token cannot publish packages');
      }

      if (!path) {
        throw MavenRegistryError.badRequest('This is not the path of a file of a Maven package');
      }

      if (!groups.accepts(path.group)) {
        throw MavenRegistryError.badRequest(`Only packages of ${groups.groups.join(', ')} can be published here`);
      }

      if (path.version !== undefined && MavenPath.isSnapshot(path.version)) {
        throw MavenRegistryError.badRequest('Snapshots cannot be published here: give the version a name of its own');
      }

      await (path.version === undefined ? this.release(request, path) : this.receive(request, path, path.version));
      response.status(201).end();
    }

    /** The end of a publish. The checksums of the metadata are of the client's, which is not kept */
    private async release(request: Request, path: MavenPath): Promise<void> {
      const content = await collectBytes(RegistryUpload.body(request, MavenRegistry.MAX_DOCUMENT_BYTES), { limit: MavenRegistry.MAX_DOCUMENT_BYTES });

      await (path.checksum ? undefined : this.publications.release(path, MavenMetadata.versionsOf(path, content)));
    }

    /** A file of a version, or the checksum the client made of it */
    private async receive(request: Request, { name, group, artifact, file, checksum }: MavenPath, version: string): Promise<void> {
      const path = { name, group, artifact, version };

      if (checksum) {
        const content = await collectBytes(RegistryUpload.body(request, MavenRegistry.MAX_CHECKSUM_BYTES), { limit: MavenRegistry.MAX_CHECKSUM_BYTES });
        // Some tools write the file's name behind it, as `sha256sum` does
        const [value = ''] = Buffer.from(content).toString('latin1').trim().split(/\s+/);

        await this.publications.verify(path, file, checksum, value.toLowerCase());

        return;
      }

      const limit = MavenRegistry.DOCUMENT.test(file) ? Math.min(this.maxFileBytes, MavenRegistry.MAX_DOCUMENT_BYTES) : this.maxFileBytes;
      // A key of its own for every upload: one that is refused or interrupted touches nothing that is there
      const storageKey = `maven/${group.replaceAll('.', '/')}/${artifact}/${version}/${randomUUID()}-${file}`;

      await this.publications.add(path, { name: file, storageKey, ...(await RegistryUpload.store(this.artifacts, storageKey, RegistryUpload.body(request, limit))) });
    }
  }

  injectDependencies(MavenRegistry, inject);

  return MavenRegistry;
}

/** The default largest file of {@link createMavenRegistry}: 256 MiB */
createMavenRegistry.MAX_FILE_BYTES = 256 * 1024 * 1024;

/** The default time after which {@link createMavenRegistry} takes a publish for given up: 10 minutes */
createMavenRegistry.ABANDONED_AFTER = 10 * 60_000;

/** The default messages of the **401** answers of {@link createMavenRegistry} */
createMavenRegistry.UNAUTHORIZED = {
  missing: 'Authentication required: add your token as the password of the repository',
  invalid: 'Invalid, revoked or expired token',
} as const satisfies Required<MavenUnauthorizedMessages>;
