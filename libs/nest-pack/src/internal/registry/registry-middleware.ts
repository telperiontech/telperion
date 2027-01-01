import type { InjectionToken, Logger } from '@nestjs/common';
import { ByteLimitError } from '@telperion/js-utils/bytes/collect-bytes';
import type { NextFunction, Request, Response } from 'express';

import type { InjectedDependencies } from '../../access/access-guard-options';
import { configured } from '../configured';
import type { ArtifactStorage } from './artifact-storage';
import { describeRequestError } from './describe-request-error';
import { RegistryAddress } from './registry-address';
import { RegistryFailure } from './registry-failure';
import type { RegistryDownloadRecord, RegistryMiddlewareInstance, RegistryOptions, RegistryUnauthorizedMessages } from './registry-options';
import { type RegistryPrincipal, RegistryPublisher } from './registry-publisher';
import { RegistrySignIn } from './registry-sign-in';

/** An answer of a registry that is not a success */
export interface RegistryError extends Error {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * What is different in the answers of the registries
 */
export interface RegistryProtocol {
  logger: Logger;

  /** The registry's error class, which its callbacks can throw too */
  Failure: {
    new (status: number, message: string, headers?: Readonly<Record<string, string>>): RegistryError;
    unauthorized(realm: string, message: string): RegistryError;
  };

  /** Writes an error as the clients read it */
  send: (response: Response, error: RegistryError) => void;

  /** The message of the **413** of an upload that is larger than so many bytes */
  tooLarge: (limit: number) => string;

  /** The default realm */
  realm: string;

  /** The default messages of the **401** answers */
  unauthorized: Required<RegistryUnauthorizedMessages>;
}

/**
 * What every registry of packages does, whatever their format: it takes the requests of its address, signs the client
 * in, asks the product who reads what, records downloads, and answers what fails. A registry adds its routes, its way
 * to publish and its error format.
 *
 * Internal to this package: not exported.
 */
export abstract class RegistryMiddleware<Reader, Tokens extends readonly InjectionToken[], Store, Storage extends ArtifactStorage, Download extends RegistryDownloadRecord<Reader>>
  implements RegistryMiddlewareInstance
{
  protected readonly address: RegistryAddress;
  protected readonly store: Store;
  protected readonly artifacts: Storage;
  protected readonly signIn: RegistrySignIn<RegistryPrincipal<Reader>>;

  /**
   * @param protocol How the registry answers
   * @param options The options of its factory
   * @param dependencies The `inject` providers
   */
  protected constructor(
    private readonly protocol: RegistryProtocol,
    private readonly options: RegistryOptions<Reader, Tokens, Store, Storage, Download>,
    protected readonly dependencies: InjectedDependencies<Tokens>,
  ) {
    const { Failure } = protocol;
    const publisher = new RegistryPublisher(options.publishToken(...dependencies));
    const realm = configured(options.realm ?? protocol.realm, ...dependencies);
    const messages = { ...protocol.unauthorized, ...configured(options.unauthorized ?? {}, ...dependencies) };

    this.address = new RegistryAddress(options.url(...dependencies));
    this.store = options.store(...dependencies);
    this.artifacts = options.artifacts(...dependencies);
    this.signIn = new RegistrySignIn<RegistryPrincipal<Reader>>({
      lockout: configured(options.lockout ?? {}, ...dependencies),
      authenticate: publisher.or((credential, client) => options.authenticate(credential, client, ...dependencies)),
      refusals: {
        locked: retryAfter => new Failure(429, 'Too many failed authentication attempts', { 'Retry-After': String(retryAfter) }),
        missing: () => Failure.unauthorized(realm, messages.missing),
        invalid: () => Failure.unauthorized(realm, messages.invalid),
      },
    });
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

    const { logger, send } = this.protocol;

    this.answer(request, response, path).catch((error: unknown) =>
      RegistryFailure.end(request, response, error, { logger, send: failure => send(response, this.#answerOf(request, failure)) }),
    );
  }

  /**
   * Answers a request of the registry; what it rejects with is answered as an error
   *
   * @param request The request
   * @param response Its response
   * @param path Its path relative to the registry's URL, as the client sent it
   */
  protected abstract answer(request: Request, response: Response, path: string): Promise<void>;

  /** What answers the request's method, or **405** */
  protected byMethod<Answer>(answers: Readonly<Record<string, Answer>>, { method }: Request): Answer {
    const answer = answers[method];

    if (answer === undefined) {
      throw new this.protocol.Failure(405, 'Method not allowed', { Allow: Object.keys(answers).join(', ') });
    }

    return answer;
  }

  /** **403** unless the principal is the publisher */
  protected requirePublisher({ kind }: RegistryPrincipal<Reader>): void {
    if (kind !== 'publisher') {
      throw new this.protocol.Failure(403, 'This token cannot publish packages');
    }
  }

  /** Whether the principal may read a package of the registry */
  protected async mayRead(principal: RegistryPrincipal<Reader>, name: string): Promise<boolean> {
    const { canRead = () => true } = this.options;

    return principal.kind === 'publisher' || (await canRead(principal.reader, name, ...this.dependencies));
  }

  /** Whether a file of a version is in the storage, as it should be; logged when it is not */
  protected async isStored(storageKey: string, version: string): Promise<boolean> {
    const stored = await this.artifacts.exists(storageKey);

    if (!stored) {
      this.protocol.logger.error(`${storageKey} of ${version} is missing from storage`);
    }

    return stored;
  }

  /**
   * Tells the product about a reader's download; the download goes on when that fails
   *
   * @param request The request
   * @param principal Who downloads
   * @param download What
   * @param label What, for the log
   */
  protected async record(request: Request, principal: RegistryPrincipal<Reader>, download: Omit<Download, 'reader' | 'ip' | 'userAgent'>, label: string): Promise<void> {
    const { downloaded = () => undefined } = this.options;

    if (principal.kind === 'publisher') {
      return;
    }

    await Promise.resolve({ ...download, reader: principal.reader, ...RegistrySignIn.clientOf(request) } as unknown as Download)
      .then(record => downloaded(record, ...this.dependencies))
      .catch((error: unknown) => this.protocol.logger.error(`The download of ${label} was not recorded: ${describeRequestError(request, error)}`));
  }

  /** The answer of an error: a registry error as it is, a body that is too large **413**, anything else **500** (logged) */
  #answerOf(request: Request, error: unknown): RegistryError {
    const { Failure, logger, tooLarge } = this.protocol;

    if (error instanceof Failure) {
      return error;
    }

    if (error instanceof ByteLimitError) {
      return new Failure(413, tooLarge(error.limit));
    }
    logger.error(`${request.method} ${request.path} failed: ${describeRequestError(request, error)}`);

    return new Failure(500, 'Internal registry error');
  }
}
