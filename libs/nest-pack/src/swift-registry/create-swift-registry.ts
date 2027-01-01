import { type INestApplicationContext, Injectable, type InjectionToken, Logger } from '@nestjs/common';
import { ByteLimitError } from '@telperion/js-utils/bytes/collect-bytes';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { StreamedArtifactStorage } from './artifact-storage';
import { configured } from '../internal/configured';
import { injectDependencies } from '../internal/inject-dependencies';
import { describeRequestError } from '../internal/registry/describe-request-error';
import { RegistryAddress } from '../internal/registry/registry-address';
import { RegistryDownload } from '../internal/registry/registry-download';
import { RegistryFailure } from '../internal/registry/registry-failure';
import { type RegistryPrincipal, RegistryPublisher } from '../internal/registry/registry-publisher';
import { RegistrySignIn } from '../internal/registry/registry-sign-in';
import type { SwiftPackageStore, SwiftVersion } from './swift-package-store';
import { SwiftPath, type SwiftPathKind } from './swift-path';
import { SwiftPublications } from './swift-publications';
import { SwiftRegistryError } from './swift-registry-error';
import type { SwiftRegistryMiddleware, SwiftRegistryOptions, SwiftRegistryType, SwiftUnauthorizedMessages } from './swift-registry-options';
import { SwiftRepository } from './swift-repository';
import { SwiftResource } from './swift-resource';
import { SwiftScopes } from './swift-scopes';
import { SwiftToolsVersion } from './swift-tools-version';

/**
 * A request of someone who signed in
 */
interface SwiftCall<Reader> {
  request: Request;
  response: Response;
  principal: RegistryPrincipal<Reader>;
  /** What the path stands for, if anything */
  path: SwiftPath | undefined;
}

/**
 * #### Create Swift Registry
 *
 * Creates a self-hosted Swift package registry for a product's private packages, e.g. a commercial iOS SDK that
 * customers add to Xcode with a token: the counterpart of `createNpmRegistry` and `createMavenRegistry` for `swift` and
 * Xcode, by the Swift Package Registry protocol (SE-0292, SE-0321, SE-0378, SE-0391). A package can hold its
 * XCFramework in its source archive, so nothing else is downloaded.
 *
 * The registry answers every request for its URL's host and path, and passes every other request through to the app, so
 * it serves a host of its own (`swift.example.com`) next to the API. Mount it with `app.use()` (or `handlers` of
 * `bootstrapService`) before the app's body parsers: it reads its own uploads. It lists releases, describes them, serves
 * their manifests and source archives, and finds packages by the URL of their repository. `PUT` publishes, with
 * `swift package-registry publish`.
 *
 * - Only packages of the `scopes` are served. Only the `publishToken` publishes; `authenticate` decides which other
 *   tokens read, and `canRead` which packages each reader reads (others are not found). Failed sign-ins are limited
 *   per IP (`lockout`).
 * - A published version never changes: the same archive again is fine, any other answers **409**. Clients pin the
 *   checksums of the archive and of `Package.swift`.
 * - A version is visible once its archive was checked: one folder with a `Package.swift`, no path or symbolic link that
 *   leads out of it.
 * - Archives are streamed in both directions, never held in memory.
 *
 * The product keeps what is its own behind the options, as for `createNpmRegistry`; the callbacks receive the `inject`
 * providers. Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createSwiftRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/swift-registry';
 *
 * export const SwiftRegistry = createSwiftRegistry({
 *   inject: [ConfigService, CustomerTokens, TypeOrmSwiftStore],
 *   url: (config: ConfigService) => config.getOrThrow('SWIFT_PUBLIC_URL'), // https://swift.example.com/
 *   scopes: ['acme'],
 *   publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
 *   authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
 *   canRead: (customer, name) => customer.packages.includes(name), // acme.sdk
 *   store: (_config, _tokens, store: TypeOrmSwiftStore) => store,
 *   artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
 *   downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
 *   realm: 'acme',
 * });
 *
 * @Module({ providers: [CustomerTokens, TypeOrmSwiftStore, SwiftRegistry] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [SwiftRegistry] });
 * ```
 * * * *
 * @param options The registry's URL and scopes, and the product's tokens and storage
 * @returns An injectable middleware class with `handler()`
 */
export function createSwiftRegistry<Reader, const Tokens extends readonly InjectionToken[] = []>(options: SwiftRegistryOptions<Reader, Tokens>): SwiftRegistryType {
  const { inject = [], canRead = () => true, downloaded = () => undefined } = options;
  const scopes = new SwiftScopes(options.scopes);

  @Injectable()
  class SwiftRegistry implements SwiftRegistryMiddleware {
    private static readonly logger = new Logger('SwiftRegistry');
    /** The version of the protocol a client asks for */
    private static readonly API_VERSION = /application\/vnd\.swift\.registry\.v(\d+)/gi;

    private readonly dependencies: InjectedDependencies<Tokens>;
    private readonly address: RegistryAddress;
    private readonly store: SwiftPackageStore;
    private readonly artifacts: StreamedArtifactStorage;
    private readonly signIn: RegistrySignIn<RegistryPrincipal<Reader>>;
    private readonly publications: SwiftPublications;

    private readonly answers: Readonly<Record<string, (call: SwiftCall<Reader>) => Promise<void>>> = {
      GET: call => this.read(call),
      HEAD: call => this.read(call),
      PUT: call => this.publish(call),
      POST: call => this.login(call),
    };

    /** What a path of a package is answered with; nothing for what does not exist */
    private readonly resources: Readonly<Partial<Record<SwiftPathKind, (path: SwiftPath, request: Request) => Promise<SwiftResource | undefined>>>> = {
      versions: async ({ name }) => SwiftResource.releases(await this.store.versions(name), this.address.baseUrl),
      version: path => this.ofVersion(path, version => SwiftResource.release(version)),
      manifest: (path, request) => this.ofVersion(path, version => this.manifest(path, version, request)),
      archive: path => this.ofVersion(path, version => this.archive(path, version)),
    };

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;

      const publisher = new RegistryPublisher(options.publishToken(...this.dependencies));
      const realm = configured(options.realm ?? 'swift', ...this.dependencies);
      const messages = { ...createSwiftRegistry.UNAUTHORIZED, ...configured(options.unauthorized ?? {}, ...this.dependencies) };

      this.address = new RegistryAddress(options.url(...this.dependencies));
      this.store = options.store(...this.dependencies);
      this.artifacts = options.artifacts(...this.dependencies);
      this.publications = new SwiftPublications({
        store: this.store,
        artifacts: this.artifacts,
        logger: SwiftRegistry.logger,
        maxArchiveBytes: configured(options.maxArchiveBytes ?? createSwiftRegistry.MAX_ARCHIVE_BYTES, ...this.dependencies),
      });
      this.signIn = new RegistrySignIn<RegistryPrincipal<Reader>>({
        lockout: configured(options.lockout ?? {}, ...this.dependencies),
        authenticate: publisher.or((credential, client) => options.authenticate(credential, client, ...this.dependencies)),
        refusals: {
          locked: retryAfter => new SwiftRegistryError(429, 'Too many failed authentication attempts', { 'Retry-After': String(retryAfter) }),
          missing: () => SwiftRegistryError.unauthorized(realm, messages.missing),
          invalid: () => SwiftRegistryError.unauthorized(realm, messages.invalid),
        },
      });
    }

    static handler(app: INestApplicationContext): RequestHandler {
      const registry = app.get(SwiftRegistry);

      return (request, response, next) => registry.use(request, response, next);
    }

    /** The answer of an error: a registry error as it is, a body that is too large **413**, anything else **500** (logged) */
    private static answerOf(request: Request, error: unknown): SwiftRegistryError {
      if (error instanceof SwiftRegistryError) {
        return error;
      }

      if (error instanceof ByteLimitError) {
        return new SwiftRegistryError(413, `The release, or a part of it, is larger than ${error.limit} bytes`);
      }
      SwiftRegistry.logger.error(`${request.method} ${request.path} failed: ${describeRequestError(request, error)}`);

      return new SwiftRegistryError(500, 'Internal registry error');
    }

    private static fail(request: Request, response: Response, error: unknown): void {
      const send = () => {
        const { status, message, headers } = SwiftRegistry.answerOf(request, error);

        // `swift` shows the detail of problem details only
        response
          .status(status)
          .set({ ...headers, 'Cache-Control': 'private, no-store', 'Content-Type': 'application/problem+json' })
          .end(JSON.stringify({ status, detail: message }));
      };

      RegistryFailure.end(request, response, error, { logger: SwiftRegistry.logger, send });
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
      // Clients refuse an answer without it
      response.set('Content-Version', '1');
      this.answer(request, response, path).catch((error: unknown) => SwiftRegistry.fail(request, response, error));
    }

    /** Signs the client in, then answers: nobody learns without a token what there is */
    private async answer(request: Request, response: Response, path: string): Promise<void> {
      const principal = await this.signIn.authenticate(request);
      const answer = this.answers[request.method];
      const versions = [...(request.get('accept') ?? '').matchAll(SwiftRegistry.API_VERSION)].map(([, version]) => version);

      if (!answer) {
        throw new SwiftRegistryError(405, 'Method not allowed', { Allow: Object.keys(this.answers).join(', ') });
      }

      if (versions.length && !versions.includes('1')) {
        throw SwiftRegistryError.badRequest('This registry speaks version 1 of the protocol');
      }
      await answer({ request, response, principal, path: SwiftPath.parse(path) });
    }

    /** Whoever comes here has a token that is good; the client keeps it */
    private login({ response, path }: SwiftCall<Reader>): Promise<void> {
      return path?.kind === 'login' ? Promise.resolve(void response.set('Cache-Control', 'private, no-store').status(200).end()) : Promise.reject(SwiftRegistryError.notFound());
    }

    private async read(call: SwiftCall<Reader>): Promise<void> {
      const { request, response, principal, path } = call;

      if (path?.kind === 'identifiers') {
        await this.identifiers(call);

        return;
      }

      const readable = path && (await this.readable(principal, path.name));
      const resource = readable ? await this.resources[path.kind]?.(path, request) : undefined;

      if (!path || !resource) {
        throw SwiftRegistryError.notFound();
      }

      await this.record(request, principal, path);
      await RegistryDownload.send(request, response, resource);
    }

    private async readable(principal: RegistryPrincipal<Reader>, name: string): Promise<boolean> {
      return scopes.accept(name) && (principal.kind === 'publisher' || (await canRead(principal.reader, name, ...this.dependencies)));
    }

    /** The packages of a repository, for a client that has a dependency by its URL */
    private async identifiers({ request, response, principal }: SwiftCall<Reader>): Promise<void> {
      const { url } = request.query;
      const repository = typeof url === 'string' ? SwiftRepository.keyOf(url) : undefined;

      if (repository === undefined) {
        throw SwiftRegistryError.badRequest('The url of a repository is missing');
      }

      const names = await this.store.packages(repository);
      const readable = await Promise.all(names.map(name => this.readable(principal, name)));
      const identifiers = names.filter((_, index) => readable[index]);

      if (!identifiers.length) {
        throw SwiftRegistryError.notFound();
      }
      response.set('Cache-Control', 'private, no-store').json({ identifiers });
    }

    private async ofVersion(path: SwiftPath, resourceOf: (version: SwiftVersion) => SwiftResource | undefined | Promise<SwiftResource | undefined>): Promise<SwiftResource | undefined> {
      const version = await this.store.version(path.name, path.version);

      return version ? resourceOf(version) : undefined;
    }

    /** `Package.swift`, or the manifest of the tools version that is asked for; without one, the protocol sends the client to `Package.swift` */
    private manifest({ folder }: SwiftPath, version: SwiftVersion, request: Request): SwiftResource | undefined {
      const url = `${this.address.baseUrl}${folder}/Package.swift`;
      const tools = request.query['swift-version'];
      const wanted = SwiftToolsVersion.of(String(tools));
      const manifest = version.manifests.find(({ file }) => (tools === undefined ? file === 'Package.swift' : wanted !== undefined && SwiftToolsVersion.ofFile(file) === wanted));

      if (!manifest && tools !== undefined) {
        throw new SwiftRegistryError(303, 'There is no manifest for this tools version', { Location: url });
      }

      return manifest && SwiftResource.manifest(version, manifest, url);
    }

    private async archive(path: SwiftPath, version: SwiftVersion): Promise<SwiftResource | undefined> {
      const available = await this.artifacts.exists(version.storageKey);

      if (!available) {
        SwiftRegistry.logger.error(`${version.storageKey} of ${path.name} ${path.version} is missing from storage`);
      }

      return available ? SwiftResource.archive(version, path, this.artifacts) : undefined;
    }

    /** Tells the product about a download, once per archive: not when a client asks about it, or goes on with the rest */
    private async record(request: Request, principal: RegistryPrincipal<Reader>, { kind, name, version }: SwiftPath): Promise<void> {
      const resumed = /^bytes=(?!0-)/.test(request.get('range') ?? '');

      if (principal.kind === 'publisher' || kind !== 'archive' || request.method !== 'GET' || resumed) {
        return;
      }

      await Promise.resolve({ name, version, reader: principal.reader, ...RegistrySignIn.clientOf(request) })
        .then(download => downloaded(download, ...this.dependencies))
        .catch((error: unknown) => SwiftRegistry.logger.error(`The download of ${name} ${version} was not recorded: ${describeRequestError(request, error)}`));
    }

    private async publish({ request, response, principal, path }: SwiftCall<Reader>): Promise<void> {
      if (principal.kind !== 'publisher') {
        throw new SwiftRegistryError(403, 'This token cannot publish packages');
      }

      if (path?.kind !== 'version') {
        throw SwiftRegistryError.badRequest('A release is published to its scope, name and version, e.g. acme/sdk/1.2.3');
      }

      if (!scopes.accept(path.name)) {
        throw SwiftRegistryError.rejected(`Only packages of ${scopes.scopes.join(', ')} can be published here`);
      }

      await this.publications.publish(path, request);
      response.status(201).set('Location', `${this.address.baseUrl}${path.folder}`).end();
    }
  }

  injectDependencies(SwiftRegistry, inject);

  return SwiftRegistry;
}

/** The default largest source archive of {@link createSwiftRegistry}: 256 MiB */
createSwiftRegistry.MAX_ARCHIVE_BYTES = 256 * 1024 * 1024;

/** The default messages of the **401** answers of {@link createSwiftRegistry} */
createSwiftRegistry.UNAUTHORIZED = {
  missing: 'Authentication required: sign in with your token',
  invalid: 'Invalid, revoked or expired token',
} as const satisfies Required<SwiftUnauthorizedMessages>;
