import { pipeline } from 'node:stream/promises';

import { type INestApplicationContext, Injectable, type InjectionToken, Logger, type NestMiddleware } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { InjectedDependencies } from '../access/access-guard-options';
import type { DockerRegistryOptions, DockerRegistryType, DockerUnauthorizedMessages } from './docker-registry-options';
import { configured } from '../internal/configured';
import { injectDependencies } from '../internal/inject-dependencies';
import { RegistryAddress } from '../internal/registry/registry-address';
import { RegistryCredential } from '../internal/registry/registry-credential';
import { RegistrySignIn } from '../internal/registry/registry-sign-in';
import { DockerRegistryError } from './docker-registry-error';
import { type ImageSource, ImageSourceError } from './image-source';
import { ReleasedContent, type ReleasedItem } from './released-content';

/**
 * An image the gate serves
 */
interface DockerImage {
  name: string;
  /** Its repository at the source */
  repository: string;
  content: ReleasedContent;
}

/**
 * A request of a reader for a manifest or a blob of an image they may pull
 */
interface DockerCall<Reader> {
  request: Request;
  response: Response;
  reader: Reader;
  image: DockerImage;
  /** A tag or a digest */
  reference: string;
}

/**
 * #### Create Docker Registry
 *
 * Creates a read-only gate in front of a product's private container images, for images that customers run themselves:
 * they sign in with `docker login registry.example.com` and their token as the password, then `docker pull`. The
 * images stay where they are (the `source`, e.g. GitHub's container registry); the gate decides who reads what.
 *
 * The gate answers every request for its URL's host and passes every other request through to the app, so it runs next
 * to the API in one service. Mount it with `app.use()` (or `handlers` of `bootstrapService`) before the app's routes.
 * It serves the read side of the OCI distribution protocol: `GET` and `HEAD` of `/v2/`, of manifests by tag and by
 * digest, and of blobs. Pushes and other writes are refused (**405**).
 *
 * - `authenticate` is asked on every request, so a token that ended stops the next pull. Failed sign-ins are limited
 *   per IP (`lockout`).
 * - Only the `images` exist, and each reader finds only those `canPull` allows; any other is not found.
 * - Only released versions (`isReleased`) are served: everything the gate hands out, manifest or blob, belongs to a
 *   released tag, so a digest is no way around it.
 * - Layers don't pass through the service when the source answers with a link, as GitHub does.
 * - A source that is down, slow or limits requests is a **502**, **503** or **429**, never "not found".
 *
 * The callbacks receive the `inject` providers, like a factory provider's `useFactory`. Express only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { bootstrapService } from '@telperion/nest-pack/bootstrap';
 * import { createDockerRegistry, GhcrImageSource } from '@telperion/nest-pack/docker-registry';
 *
 * export const DockerRegistry = createDockerRegistry({
 *   inject: [ConfigService, CustomerTokens],
 *   url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'), // https://registry.example.com
 *   source: (config: ConfigService) => new GhcrImageSource({ token: config.getOrThrow('GHCR_TOKEN') }),
 *   images: { server: 'acme-corp/server', worker: 'acme-corp/worker' },
 *   authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
 *   canPull: (customer, name) => customer.images.includes(name),
 *   downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
 *   realm: 'acme',
 *   unauthorized: { invalid: 'This Acme token is not valid any more: see https://docs.example.com/token' },
 * });
 *
 * @Module({ providers: [CustomerTokens, DockerRegistry] })
 * export class AppModule {}
 *
 * await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [DockerRegistry] });
 * ```
 * * * *
 * @param options The registry's URL, its images and their source, and the product's tokens
 * @returns An injectable middleware class with `handler()`
 */
export function createDockerRegistry<Reader, const Tokens extends readonly InjectionToken[] = []>(options: DockerRegistryOptions<Reader, Tokens>): DockerRegistryType {
  const { inject = [], isReleased = (tag: string) => createDockerRegistry.VERSION_TAG.test(tag), downloaded = () => undefined } = options;

  @Injectable()
  class DockerRegistry implements NestMiddleware {
    private static readonly logger = new Logger('DockerRegistry');
    private static readonly HEADERS = { 'Docker-Distribution-Api-Version': 'registry/2.0', 'Cache-Control': 'private, no-store' };
    private static readonly CONTENT = /^v2\/(.+)\/(manifests|blobs)\/([^/]+)$/;
    /** A repository name of the protocol */
    private static readonly NAME = /^[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*$/;

    private readonly dependencies: InjectedDependencies<Tokens>;
    private readonly address: RegistryAddress;
    private readonly source: ImageSource;
    private readonly images: ReadonlyMap<string, DockerImage>;
    private readonly signIn: RegistrySignIn<Reader>;

    private readonly answers: Readonly<Record<string, (call: DockerCall<Reader>) => Promise<void>>> = {
      manifests: call => this.manifest(call),
      blobs: call => this.blob(call),
    };

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
      this.address = new RegistryAddress(options.url(...this.dependencies));
      this.source = options.source(...this.dependencies);
      this.images = new Map(Object.entries(configured(options.images, ...this.dependencies)).map(([name, repository]) => [name, this.imageOf(name, repository)]));

      const realm = configured(options.realm ?? 'docker', ...this.dependencies);
      const messages = { ...createDockerRegistry.UNAUTHORIZED, ...configured(options.unauthorized ?? {}, ...this.dependencies) };

      this.signIn = new RegistrySignIn<Reader>({
        lockout: configured(options.lockout ?? {}, ...this.dependencies),
        authenticate: (credential, client) => options.authenticate(credential, client, ...this.dependencies),
        refusals: {
          locked: retryAfter => new DockerRegistryError(429, 'TOOMANYREQUESTS', 'Too many failed authentication attempts', { 'Retry-After': String(retryAfter) }),
          missing: () => DockerRegistryError.unauthorized(realm, messages.missing),
          invalid: () => DockerRegistryError.unauthorized(realm, messages.invalid),
        },
      });

      if (this.address.pathPrefix !== '/') {
        throw new Error('The Docker registry needs a host of its own: its URL cannot have a path');
      }
    }

    static handler(app: INestApplicationContext): RequestHandler {
      const registry = app.get(DockerRegistry);

      return (request, response, next) => registry.use(request, response, next);
    }

    /** Writes an answer as it is: Express would add a charset to its type and an ETag */
    private static send(response: Response, status: number, headers: Record<string, string>, body: Uint8Array): void {
      response.writeHead(status, { ...DockerRegistry.HEADERS, 'Content-Length': String(body.length), ...headers }).end(body);
    }

    private static json(response: Response, status: number, headers: Record<string, string>, body: unknown): void {
      DockerRegistry.send(response, status, { 'Content-Type': 'application/json', ...headers }, Buffer.from(JSON.stringify(body)));
    }

    /**
     * An error for the log, without what must not be in one: the client's credentials, and the query of links, where
     * a signed link has its signature. The errors of this package hold neither; those of the product's callbacks and
     * of other sources might.
     */
    private static describe(request: Request, error: unknown): string {
      const authorization = request.get('authorization');

      return [authorization?.trim().split(/\s+/)[1], RegistryCredential.of(authorization)]
        .flatMap(secret => secret || [])
        .reduce((text, secret) => text.replaceAll(secret, '[credentials]'), describeError(error))
        .replace(/(https?:\/\/[^\s?#]+)[?#][^\s"'<>]*/g, '$1');
    }

    /** The answer of an error: the protocol's as it is, the source's with its status, anything else **500** */
    private static answerOf(request: Request, error: unknown): DockerRegistryError {
      if (error instanceof DockerRegistryError) {
        return error;
      }
      DockerRegistry.logger.error(`${request.method} ${request.path} failed: ${DockerRegistry.describe(request, error)}`);

      return error instanceof ImageSourceError ? DockerRegistry.unavailable(error) : new DockerRegistryError(500, 'UNKNOWN', 'Internal registry error');
    }

    private static unavailable({ status, retryAfter }: ImageSourceError): DockerRegistryError {
      const headers: Record<string, string> = retryAfter ? { 'Retry-After': String(retryAfter) } : {};

      return status === 429
        ? new DockerRegistryError(status, 'TOOMANYREQUESTS', 'Too many downloads at the moment, try again later', headers)
        : new DockerRegistryError(status, 'UNAVAILABLE', 'The images cannot be reached at the moment, try again later', headers);
    }

    /** Whether an answer ended because the client did, e.g. a pull that was cancelled */
    private static clientLeft(response: Response, error: unknown): boolean {
      const { code, name } = error as { code?: string; name?: string };

      return response.headersSent ? code === 'ERR_STREAM_PREMATURE_CLOSE' || name === 'AbortError' : response.closed;
    }

    /** Answers an error, or ends the connection when the answer has started; a client that left needs neither */
    private static fail(request: Request, response: Response, error: unknown): void {
      if (DockerRegistry.clientLeft(response, error)) {
        response.destroy();

        return;
      }

      if (response.headersSent) {
        DockerRegistry.logger.error(`${request.method} ${request.path} failed after the answer started: ${DockerRegistry.describe(request, error)}`);
        response.destroy();

        return;
      }

      const { status, code, message, headers } = DockerRegistry.answerOf(request, error);
      DockerRegistry.json(response, status, headers, { errors: [{ code, message }] });
    }

    use(request: Request, response: Response, next: NextFunction): void {
      const path = this.address.pathOf(request);

      if (path === undefined) {
        next();

        return;
      }
      this.answer(request, response, path).catch((error: unknown) => DockerRegistry.fail(request, response, error));
    }

    private imageOf(name: string, repository: string): DockerImage {
      if (![name, repository].every(value => DockerRegistry.NAME.test(value))) {
        throw new Error(`'${name}': '${repository}' is not a valid image: names are lower case, e.g. 'acme/server'`);
      }

      return { name, repository, content: new ReleasedContent(this.source, repository, async tag => isReleased(tag, name, ...this.dependencies)) };
    }

    /** Signs the reader in, then answers: nobody learns without a token what there is */
    private async answer(request: Request, response: Response, path: string): Promise<void> {
      if (!/^v2(\/|$)/.test(path)) {
        throw new DockerRegistryError(404, 'UNSUPPORTED', 'Not found');
      }

      const reader = await this.signIn.authenticate(request);

      if (!['GET', 'HEAD'].includes(request.method)) {
        throw new DockerRegistryError(405, 'UNSUPPORTED', 'This registry is read-only: images can only be pulled', { Allow: 'GET, HEAD' });
      }

      if (/^v2\/?$/.test(path)) {
        DockerRegistry.json(response, 200, {}, {});

        return;
      }

      const [, name = '', kind = '', reference = ''] = DockerRegistry.CONTENT.exec(path) ?? [];
      const image = this.images.get(name);

      if (!image || !(await options.canPull(reader, name, ...this.dependencies))) {
        throw new DockerRegistryError(404, 'NAME_UNKNOWN', 'Image not found');
      }
      await this.answers[kind]?.({ request, response, reader, image, reference });
    }

    /** `HEAD` reads the manifest too, so what it leads to is known when the client asks for it */
    private async manifest({ request, response, image, reference }: DockerCall<Reader>): Promise<void> {
      const manifest = await image.content.manifest(reference, request.get('accept'));

      if (!manifest) {
        throw new DockerRegistryError(404, 'MANIFEST_UNKNOWN', 'This version was not found');
      }
      DockerRegistry.send(response, 200, { 'Content-Type': manifest.mediaType, 'Docker-Content-Digest': manifest.digest }, manifest.content);
    }

    private async blob(call: DockerCall<Reader>): Promise<void> {
      const { request, response, image, reference: digest } = call;
      const item = await image.content.find(digest);
      const gone = new AbortController();
      response.once('close', () => gone.abort());

      const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
      const blob = item && (await this.source.blob({ repository: image.repository, digest, method, signal: gone.signal }));

      if (!item || !blob) {
        throw new DockerRegistryError(404, 'BLOB_UNKNOWN', 'This part of the image was not found');
      }

      if (method === 'GET' && item.kind === 'config') {
        this.record(call, item);
      }

      if (blob.kind === 'redirect') {
        DockerRegistry.send(response, 307, { Location: blob.location, 'Docker-Content-Digest': digest }, Buffer.alloc(0));

        return;
      }
      response.writeHead(200, {
        ...DockerRegistry.HEADERS,
        'Content-Type': 'application/octet-stream',
        'Docker-Content-Digest': digest,
        ...(blob.size === undefined ? {} : { 'Content-Length': String(blob.size) }),
      });

      if (method === 'HEAD') {
        blob.body.destroy();
        response.end();

        return;
      }
      await pipeline(blob.body, response);
    }

    /** Tells the product about a pull, without holding it up */
    private record({ request, reader, image: { name } }: DockerCall<Reader>, { tag: version, manifest: digest }: ReleasedItem): void {
      Promise.resolve({ name, version, digest, reader, ...RegistrySignIn.clientOf(request) })
        .then(download => downloaded(download, ...this.dependencies))
        .catch((error: unknown) => DockerRegistry.logger.error(`The download of ${name}:${version} was not recorded: ${DockerRegistry.describe(request, error)}`));
    }
  }

  injectDependencies(DockerRegistry, inject);

  return DockerRegistry;
}

/** The tags {@link createDockerRegistry} takes for released versions by default: `1.2.3`, `v1.2.3` */
createDockerRegistry.VERSION_TAG = /^v?\d+\.\d+\.\d+$/;

/** The default messages of the **401** answers of {@link createDockerRegistry} */
createDockerRegistry.UNAUTHORIZED = {
  missing: 'Authentication required: sign in with docker login and your token as the password',
  invalid: 'Invalid, revoked or expired token',
} as const satisfies Required<DockerUnauthorizedMessages>;
