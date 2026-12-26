import { createHash } from 'node:crypto';

import { ByteLimitError, collectBytes } from '@telperion/js-utils/bytes/collect-bytes';
import { catchInstance } from '@telperion/js-utils/error/catch-instance';
import type { Request, Response } from 'express';

import { NpmRegistryError } from './npm-registry-error';

/**
 * Reading and writing registry requests on Express.
 *
 * Internal to this entry point: not exported.
 */
export class NpmHttp {
  /**
   * Writes a JSON answer
   *
   * @param response The response
   * @param status Its status
   * @param body Its body
   */
  static json(response: Response, status: number, body: unknown): void {
    response.status(status).type('application/json').send(JSON.stringify(body));
  }

  /**
   * Writes a document that differs per reader only in being access-controlled: private, revalidated by its ETag
   * (**304** when the client has it)
   *
   * @param request The request, with its `If-None-Match`
   * @param response The response
   * @param document The document
   */
  static revalidated(request: Request, response: Response, document: unknown): void {
    const body = JSON.stringify(document);
    const etag = `"${createHash('sha1').update(body).digest('hex')}"`;    const fresh = request.get('if-none-match') === etag;

    response.set({ ETag: etag, 'Cache-Control': 'private, max-age=0' });
    response.status(fresh ? 304 : 200).type('application/json').send(fresh ? undefined : body);
  }

  /**
   * Reads a JSON body of at most `max` bytes; the app's body parsers have not run (the registry comes before them)
   *
   * @param request The request
   * @param max The largest body in bytes
   * @returns The parsed body
   * @throws {NpmRegistryError} **413** for a larger body, **400** for one that is not JSON
   */
  static async readJson(request: Request, max: number): Promise<unknown> {
    // Refused before reading when the request tells its size
    if (Number(request.get('content-length') ?? 0) > max) {
      NpmHttp.#tooLarge();
    }

    const body = await collectBytes(request as AsyncIterable<Buffer>, { limit: max }).catch(catchInstance(ByteLimitError, NpmHttp.#tooLarge));

    return NpmHttp.#parse(new TextDecoder('utf-8', { ignoreBOM: true }).decode(body));
  }

  /** Refuses the body: **413**, and the connection ends as its rest is not read */
  static #tooLarge(this: void): never {
    throw new NpmRegistryError(413, 'Request body is too large', { Connection: 'close' });
  }

  /** The body as JSON, or **400** */
  static #parse(body: string): unknown {
    try {
      return JSON.parse(body) as unknown;
    } catch {
      throw NpmRegistryError.badRequest('Request body is not valid JSON');
    }
  }
}
