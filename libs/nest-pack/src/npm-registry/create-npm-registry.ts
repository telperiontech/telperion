import { pipeline } from 'node:stream/promises';

import { type INestApplicationContext, Injectable, type InjectionToken, Logger } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { concurrencyLimit } from '@telperion/js-utils/promise';
import { safeEqual } from '@telperion/node-utils/crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { ArtifactStorage } from './artifact-storage';
import type { NpmClient, NpmPrincipal, NpmRegistryMiddleware, NpmRegistryOptions, NpmRegistryType, NpmUnauthorizedMessages } from './npm-registry-options';
import { configured } from '../internal/configured';
import { injectDependencies } from '../internal/inject-dependencies';
import { NpmAuthLockout } from './npm-auth-lockout';
import { NpmCredential } from './npm-credential';
import { NpmHttp } from './npm-http';
import { NpmNames } from './npm-names';
import { type NpmPackageStore, NpmVersionExistsError } from './npm-package-store';
import { NpmPackument } from './npm-packument';
import { NpmPublication } from './npm-publication';
import { NpmRegistryError } from './npm-registry-error';

/**
 * A registry request a route answers: the request, its response and the route's path parameters
 */
interface NpmCall {
  request: Request;
  response: Response;
  params: readonly string[];
}

/**
 * A route of the registry, relative to its base URL, with the scope's slash decoded
 */
interface NpmRoute {
  method: 'GET' | 'PUT' | 'DELETE';
  path: RegExp;
  answer: (call: NpmCall) => Promise<void>;
}

/**
 * #### Create npm Registry
 *
 * Creates a self-hosted npm registry for a product's private packages, e.g. a commercial SDK that customers install
 * with a token: `.npmrc` routes the product's scope to the registry's URL, with the customer's token.
 *
 * The registry answers every request for its URL's host and path, and passes every other request through to the app,
 * so it serves a host of its own (`npm.example.com`) next to the API. Mount it with `app.use()` (or `handlers` of
 * `bootstrapService`) before the app's body parsers: it reads its own, large, publish bodies. Routes:
 *
 * - `GET -/ping`, `GET -/whoami`
 * - `GET <name>` the packument (private, revalidated by ETag), `PUT <name>` publish
 * - `GET <name>/-/<file>.tgz` a tarball
 * - `GET -/package/<name>/dist-tags`, `PUT` and `DELETE -/package/<name>/dist-tags/<tag>`
 *
 * Only packages of the `scopes` are served. Published versions are immutable: there is no unpublish, a version can't
 * be published twice (**409**), and publishes run one at a time. Only the `publishToken` publishes and changes
 * dist-tags; `authenticate` decides which other tokens read, and `canRead` which packages each reader reads (others
 * are not found). Failed sign-ins are limited per IP (`lockout`).
 *
 * The product keeps what is its own behind the options: its tokens (`authenticate`), entitlements (`canRead`), where
 * the metadata and tarballs are kept (`store`, `artifacts`) and download records (`downloaded`). The callbacks receive
 * the `inject` providers, like a factory provider's `useFactory`; `publisher`, `realm`, `unauthorized`,
 * `maxPublishBytes` and `lockout` are values, or functions of those providers (e.g. reading the app's config), read
 * once. `checkWritable()` of the injected registry tells a health check whether the tarballs can be stored. Express
 * only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createNpmRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/npm-registry';
 *
 * export const NpmRegistry = createNpmRegistry({
 *   inject: [ConfigService, CustomerTokens, TypeOrmNpmStore],
 *   url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'), // https://npm.example.com/
 *   scopes: ['@acme'],
 *   publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
 *   authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
 *   canRead: (customer, name) => customer.packages.includes(name),
 *   username: customer => `customer-${customer.id}`,
 *   store: (_config, _tokens, store: TypeOrmNpmStore) => store,
 *   artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
 *   downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
 *   realm: 'acme',
 *   unauthorized: { missing: 'Add your Acme token to .npmrc: see https://docs.example.com/install' },
 *   maxPublishBytes: (config: ConfigService) => config.get('REGISTRY_MAX_PUBLISH_BYTES', createNpmRegistry.MAX_PUBLISH_BYTES),
 * });
 *
 * @Module({ providers: [CustomerTokens, TypeOrmNpmStore, NpmRegistry] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [NpmRegistry] });
 * ```
 * * * *
 * @param options The registry's URL and scopes, and the product's tokens and storage
 * @returns An injectable middleware class with `handler()`
 */
export function createNpmRegistry<Reader, const Tokens extends readonly InjectionToken[] = []>(options: NpmRegistryOptions<Reader, Tokens>): NpmRegistryType {
  const { inject = [], canRead = () => true, downloaded = () => undefined } = options;
  const names = new NpmNames(options.scopes);
  const scoped = '@[^/]+/[^/]+';

  @Injectable()
  class NpmRegistry implements NpmRegistryMiddleware {
    private static readonly logger = new Logger('NpmRegistry');

    private readonly dependencies: InjectedDependencies<Tokens>;
    /** The base URL, ending with `/` */
    private readonly baseUrl: string;
    private readonly host: string;
    private readonly pathPrefix: string;
    private readonly publishToken: string | undefined;
    private readonly store: NpmPackageStore;
    private readonly artifacts: ArtifactStorage;
    /** The user name of the publisher */
    private readonly publisher: string;
    /** The realm of the challenge of **401** answers */
    private readonly realm: string;
    /** The messages of **401** answers */
    private readonly unauthorized: Required<NpmUnauthorizedMessages>;
    /** The largest publish body in bytes */
    private readonly maxPublishBytes: number;
    private readonly lockout: NpmAuthLockout;
    /** Publishes run one at a time, so the existence check, file write and record can't interleave (one replica) */
    private readonly publishes = concurrencyLimit(1);

    private readonly routes: readonly NpmRoute[] = [
      { method: 'GET', path: /^-\/ping$/, answer: ({ response }) => Promise.resolve(NpmHttp.json(response, 200, {})) },
      { method: 'GET', path: /^-\/whoami$/, answer: call => this.whoami(call) },
      { method: 'GET', path: new RegExp(`^-/package/(${scoped})/dist-tags$`), answer: call => this.listDistTags(call) },
      { method: 'PUT', path: new RegExp(`^-/package/(${scoped})/dist-tags/([^/]+)$`), answer: call => this.setDistTag(call) },
      { method: 'DELETE', path: new RegExp(`^-/package/(${scoped})/dist-tags/([^/]+)$`), answer: call => this.removeDistTag(call) },
      { method: 'GET', path: new RegExp(`^(${scoped})/-/([^/]+)$`), answer: call => this.tarball(call) },
      { method: 'GET', path: new RegExp(`^(${scoped})$`), answer: call => this.packument(call) },
      { method: 'PUT', path: new RegExp(`^(${scoped})$`), answer: call => this.publish(call) },
    ];

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;

      const url = new URL(options.url(...this.dependencies));
      this.pathPrefix = url.pathname.replace(/\/*$/, '/');
      this.host = url.hostname.toLowerCase();
      this.baseUrl = `${url.origin}${this.pathPrefix}`;
      this.publishToken = options.publishToken(...this.dependencies) || undefined;
      this.store = options.store(...this.dependencies);
      this.artifacts = options.artifacts(...this.dependencies);
      this.publisher = configured(options.publisher ?? 'publisher', ...this.dependencies);
      this.realm = configured(options.realm ?? 'npm', ...this.dependencies);
      this.unauthorized = { ...createNpmRegistry.UNAUTHORIZED, ...configured(options.unauthorized ?? {}, ...this.dependencies) };
      this.maxPublishBytes = configured(options.maxPublishBytes ?? createNpmRegistry.MAX_PUBLISH_BYTES, ...this.dependencies);
      this.lockout = new NpmAuthLockout(configured(options.lockout ?? {}, ...this.dependencies));

      if ((this.publishToken?.length ?? Infinity) < createNpmRegistry.MIN_PUBLISH_TOKEN_LENGTH) {
        throw new Error(`The registry's publish token must be a random value of at least ${createNpmRegistry.MIN_PUBLISH_TOKEN_LENGTH} characters`);
      }
    }

    static handler(app: INestApplicationContext): RequestHandler {
      const registry = app.get(NpmRegistry);

      return (request, response, next) => registry.use(request, response, next);
    }

    /** The client's IP and user agent */
    private static clientOf(request: Request): NpmClient {
      return { ip: request.ip ?? request.socket.remoteAddress ?? '', userAgent: request.get('user-agent') };
    }

    /** The path with its escapes (e.g. the scope's `%2f`) decoded, or **400** */
    private static decode(path: string): string {
      try {
        return decodeURIComponent(path);
      } catch {
        throw NpmRegistryError.badRequest('Malformed URL');
      }
    }

    /** **403** unless the principal is the publisher */
    private static requirePublisher(principal: NpmPrincipal<Reader>): void {
      if (principal.kind !== 'publisher') {
        throw new NpmRegistryError(403, 'This token cannot publish packages');
      }
    }

    /** **400** unless the dist-tag is valid */
    private static requireDistTag(tag: string): void {
      if (!NpmNames.isDistTag(tag)) {
        throw NpmRegistryError.badRequest(`'${tag}' is not a valid dist-tag`);
      }
    }

    /** The answer of an error: a registry error as it is, anything else **500** (logged) */
    private static answerOf(request: Request, error: unknown): NpmRegistryError {
      return error instanceof NpmRegistryError
        ? error
        : (NpmRegistry.logger.error(`${request.method} ${request.path} failed: ${describeError(error)}`), new NpmRegistryError(500, 'Internal registry error'));
    }

    /** Answers an error, or ends the connection when the answer has started */
    private static fail(request: Request, response: Response, error: unknown): void {
      if (response.headersSent) {
        NpmRegistry.logger.error(`${request.method} ${request.path} failed after the answer started: ${describeError(error)}`);
        response.destroy();

        return;
      }

      const answer = NpmRegistry.answerOf(request, error);
      response.set(answer.headers);
      NpmHttp.json(response, answer.status, { error: answer.message });
    }

    checkWritable(): Promise<void> {
      return this.artifacts.checkWritable();
    }

    use(request: Request, response: Response, next: NextFunction): void {
      const path = this.pathOf(request);

      if (path === undefined) {
        next();

        return;
      }
      this.answer(request, response, path).catch((error: unknown) => NpmRegistry.fail(request, response, error));
    }

    /** The path relative to the base URL, or `undefined` for a request that is not the registry's */
    private pathOf(request: Request): string | undefined {
      const ours = (request.hostname ?? '').toLowerCase() === this.host && request.path.startsWith(this.pathPrefix);

      return ours ? request.path.slice(this.pathPrefix.length) : undefined;
    }

    /** Answers with the route of the path and method: **405** for a path of another method, **404** for any other */
    private answer(request: Request, response: Response, rawPath: string): Promise<void> {
      return Promise.resolve(rawPath)
        .then(path => NpmRegistry.decode(path))
        .then(path => {
          const matches = this.routes.flatMap(route => [route.path.exec(path)].filter(match => match !== null).map(match => ({ route, params: match.slice(1) })));
          const match = matches.find(({ route }) => route.method === request.method);

          if (!match) {
            throw matches.length ? new NpmRegistryError(405, 'Method not allowed') : NpmRegistryError.notFound();
          }

          return match.route.answer({ request, response, params: match.params });
        });
    }

    /** Who signed in: the publisher, a reader, or **401** (counted against the IP) */
    private authenticate(request: Request): Promise<NpmPrincipal<Reader>> {
      const client = NpmRegistry.clientOf(request);

      return Promise.resolve(NpmCredential.of(request.get('authorization'))).then(credential => {
        this.lockout.assertOpen(client.ip);

        if (!credential) {
          throw NpmRegistryError.unauthorized(this.realm, this.unauthorized.missing);
        }

        if (this.publishToken !== undefined && safeEqual(credential, this.publishToken)) {
          return { kind: 'publisher' } as const;
        }

        return Promise.resolve(options.authenticate(credential, client, ...this.dependencies)).then(reader => {
          if (reader === null || reader === undefined) {
            this.lockout.fail(client.ip);

            throw NpmRegistryError.unauthorized(this.realm, this.unauthorized.invalid);
          }

          return { kind: 'reader', reader } as const;
        });
      });
    }

    /** Who signed in, when they may read the package; **404** for a package of another scope or one they may not read */
    private reading(request: Request, name: string): Promise<NpmPrincipal<Reader>> {
      return this.authenticate(request).then(principal =>
        Promise.resolve(names.accepts(name) && (principal.kind === 'publisher' || canRead(principal.reader, name, ...this.dependencies))).then(readable =>
          readable ? principal : Promise.reject(NpmRegistryError.notFound()),
        ),
      );
    }

    /** The package's versions; **404** for a package without one */
    private versionsOf(name: string) {
      return this.store
        .versions(name)
        .then(versions => (versions.length ? versions : Promise.reject(NpmRegistryError.notFound(`Package '${name}' not found`))));
    }

    private whoami({ request, response }: NpmCall): Promise<void> {
      return this.authenticate(request).then(principal =>
        NpmHttp.json(response, 200, { username: principal.kind === 'publisher' ? this.publisher : options.username(principal.reader, ...this.dependencies) }),
      );
    }

    private packument({ request, response, params: [name = ''] }: NpmCall): Promise<void> {
      return this.reading(request, name)
        .then(() => Promise.all([this.versionsOf(name), this.store.distTags(name)]))
        .then(([versions, tags]) => NpmHttp.revalidated(request, response, NpmPackument.of(name, versions, tags, this.baseUrl).body));
    }

    private tarball({ request, response, params: [name = '', filename = ''] }: NpmCall): Promise<void> {
      return this.reading(request, name).then(async principal => {
        const version = NpmNames.versionOf(name, filename) ?? '';
        const record = version ? await this.store.version(name, version) : undefined;

        if (!record) {
          throw NpmRegistryError.notFound(`${name}@${version} not found`);
        }

        if (!(await this.artifacts.exists(record.storageKey))) {
          NpmRegistry.logger.error(`Artifact ${record.storageKey} of ${name}@${version} is missing from storage`);

          throw NpmRegistryError.notFound(`${name}@${version} is not available`);
        }
        await (principal.kind === 'reader'
          ? Promise.resolve()
              .then(() => downloaded({ name, version, reader: principal.reader, ...NpmRegistry.clientOf(request) }, ...this.dependencies))
              .catch((error: unknown) => NpmRegistry.logger.error(`The download of ${name}@${version} was not recorded: ${describeError(error)}`))
          : undefined);

        response.status(200).set({ 'Content-Type': 'application/octet-stream', 'Content-Length': String(record.size), 'Cache-Control': 'private, max-age=0' });
        await pipeline(this.artifacts.createReadStream(record.storageKey), response);
      });
    }

    private publish({ request, response, params: [name = ''] }: NpmCall): Promise<void> {
      return this.authenticate(request)
        .then(principal => {
          NpmRegistry.requirePublisher(principal);

          if (!names.accepts(name)) {
            throw NpmRegistryError.badRequest(`Only ${names.scopes.join(', ')} packages can be published here`);
          }

          return NpmHttp.readJson(request, this.maxPublishBytes);
        })
        .then(body => this.publishes(() => this.record(NpmPublication.parse(name, body, new Date()))))
        .catch((error: unknown) => Promise.reject(error instanceof NpmVersionExistsError ? new NpmRegistryError(409, error.message) : error))
        .then(() => NpmHttp.json(response, 201, { ok: true, success: true }));
    }

    /** Stores the tarball, then records the version; removes the tarball again when the record fails */
    private record({ version, tarball, tags }: NpmPublication): Promise<void> {
      const { name, storageKey } = version;

      return this.store
        .version(name, version.version)
        .then(existing => (existing ? Promise.reject(new NpmVersionExistsError(name, version.version)) : this.artifacts.put(storageKey, tarball)))
        .then(() =>
          this.store.addVersion(version, tags).catch((error: unknown) =>
            this.artifacts
              .delete(storageKey)
              .catch((cleanup: unknown) => NpmRegistry.logger.error(`${storageKey} was not removed after a failed publish: ${describeError(cleanup)}`))
              .then(() => Promise.reject(error)),
          ),
        )
        .then(() => NpmRegistry.logger.log(`Published ${name}@${version.version} (${tags.join(', ')})`));
    }

    private listDistTags({ request, response, params: [name = ''] }: NpmCall): Promise<void> {
      return this.reading(request, name)
        .then(() => this.versionsOf(name))
        .then(() => this.store.distTags(name))
        .then(tags => NpmHttp.json(response, 200, tags));
    }

    private setDistTag({ request, response, params: [name = '', tag = ''] }: NpmCall): Promise<void> {
      return this.reading(request, name)
        .then(principal => {
          NpmRegistry.requirePublisher(principal);
          NpmRegistry.requireDistTag(tag);

          return NpmHttp.readJson(request, this.maxPublishBytes);
        })
        .then(version => {
          if (typeof version !== 'string' || !NpmNames.isVersion(version)) {
            throw NpmRegistryError.badRequest('The request body must be a JSON string with the version');
          }

          return this.store.version(name, version).then(record => (record ? this.store.setDistTag(name, tag, version) : Promise.reject(NpmRegistryError.notFound(`${name}@${version} not found`))));
        })
        .then(() => NpmHttp.json(response, 200, { ok: true }));
    }

    private removeDistTag({ request, response, params: [name = '', tag = ''] }: NpmCall): Promise<void> {
      return this.reading(request, name)
        .then(principal => {
          NpmRegistry.requirePublisher(principal);
          NpmRegistry.requireDistTag(tag);

          if (tag === 'latest') {
            throw NpmRegistryError.badRequest("The 'latest' tag cannot be removed");
          }

          return this.versionsOf(name);
        })
        .then(() => this.store.removeDistTag(name, tag))
        .then(() => NpmHttp.json(response, 200, { ok: true }));
    }
  }

  injectDependencies(NpmRegistry, inject);

  return NpmRegistry;
}

/** The default largest publish body of {@link createNpmRegistry}: 50 MiB */
createNpmRegistry.MAX_PUBLISH_BYTES = 50 * 1024 * 1024;

/** The default messages of the **401** answers of {@link createNpmRegistry} */
createNpmRegistry.UNAUTHORIZED = {
  missing: 'Authentication required: add your token to .npmrc',
  invalid: 'Invalid, revoked or expired token',
} as const satisfies Required<NpmUnauthorizedMessages>;

/** The shortest publish token {@link createNpmRegistry} accepts */
createNpmRegistry.MIN_PUBLISH_TOKEN_LENGTH = 32;
