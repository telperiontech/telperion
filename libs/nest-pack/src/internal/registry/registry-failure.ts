import type { Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

import { describeRequestError } from './describe-request-error';

/**
 * What a {@link RegistryFailure} needs from its registry
 */
export interface RegistryFailureOptions {
  logger: Logger;

  /** Sends the answer of the error, in the error format of the registry's protocol */
  send: (error: unknown) => void;
}

/**
 * Ends a registry request that failed.
 *
 * Internal to this package: not exported.
 */
export class RegistryFailure {
  /**
   * Answers the error, or ends the connection when the answer has started; a client that left needs neither
   *
   * @param request The request
   * @param response Its response
   * @param error Why it failed
   * @param options How the registry answers an error
   */
  static end(request: Request, response: Response, error: unknown, { logger, send }: RegistryFailureOptions): void {
    if (RegistryFailure.#clientLeft(request, response, error)) {
      response.destroy();

      return;
    }

    if (response.headersSent) {
      logger.error(`${request.method} ${request.path} failed after the answer started: ${describeRequestError(request, error)}`);
      response.destroy();

      return;
    }

    // Clients read the answer only once their upload is sent: its rest goes nowhere (Node ends it with its `requestTimeout`)
    request.resume();
    send(error);
  }

  /** Whether the client is gone: in the middle of its upload, or of the answer */
  static #clientLeft(request: Request, response: Response, error: unknown): boolean {
    return (request.destroyed && !request.complete) || (response.headersSent && (error as { code?: string }).code === 'ERR_STREAM_PREMATURE_CLOSE');
  }
}
