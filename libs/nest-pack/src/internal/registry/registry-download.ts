import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import type { Request, Response } from 'express';

import type { ArtifactRange } from './artifact-storage';

/**
 * A file a registry hands out. Its content never changes under the same entity tag.
 */
export interface RegistryFile {
  /** Its size in bytes */
  size: number;

  /** Its media type */
  type: string;

  /** Its entity tag, without the quotes: a digest of its content */
  etag: string;

  /** When it was published */
  modified: Date;

  /** More headers, e.g. its checksums */
  headers?: Readonly<Record<string, string>>;

  /** Reads the file, or a part of it */
  open: (range?: ArtifactRange) => Readable;
}

/** How a request for a file is answered */
interface FileAnswer {
  status: number;
  headers?: Record<string, string>;
  /** The content, when the answer has one */
  content?: () => Readable;
}

/**
 * Answers requests for a registry's files: whole or a part (`Range`), or only when they changed.
 *
 * Internal to this package: not exported.
 */
export class RegistryDownload {
  /**
   * @param request A `GET` or `HEAD` request
   * @param response Its response
   * @param file The file it asks for
   */
  static async send(request: Request, response: Response, file: RegistryFile): Promise<void> {
    response.set({
      'Content-Type': file.type,
      'Cache-Control': 'private, max-age=0',
      'Accept-Ranges': 'bytes',
      'Last-Modified': file.modified.toUTCString(),
      'X-Content-Type-Options': 'nosniff',
      ETag: `"${file.etag}"`,
      ...file.headers,
    });

    const { status, headers = {}, content } = RegistryDownload.#answerOf(request, file);
    response.status(status).set(headers);

    await (content && request.method !== 'HEAD' ? pipeline(content(), response) : response.end());
  }

  /**
   * @param request A request for a file
   * @returns Whether it begins a download: it does not only ask about the file, or go on with the rest of it
   */
  static begins(request: Request): boolean {
    return request.method === 'GET' && !/^bytes=(?!0-)/.test(request.get('range') ?? '');
  }

  /** The first answer whose condition holds, in the order of RFC 9110 (13.2.2) */
  static #answerOf(request: Request, file: RegistryFile): FileAnswer {
    const { size } = file;
    const ranges = request.method === 'GET' && RegistryDownload.#sameSince(request, file) ? request.range(size, { combine: true }) : undefined;
    // Several parts at once are answered with the whole file, as a server may
    const part = Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1 ? ranges[0] : undefined;
    const answers: readonly (FileAnswer | false | undefined)[] = [
      !RegistryDownload.#preconditions(request, file) && { status: 412 },
      request.fresh && { status: 304 },
      ranges === -1 && { status: 416, headers: { 'Content-Range': `bytes */${size}` } },
      part && {
        status: 206,
        headers: { 'Content-Range': `bytes ${part.start}-${part.end}/${size}`, 'Content-Length': String(part.end - part.start + 1) },
        content: () => file.open({ start: part.start, end: part.end }),
      },
    ];

    return answers.find(answer => !!answer) || { status: 200, headers: { 'Content-Length': String(size) }, content: () => file.open() };
  }

  /** `If-Match`, or else `If-Unmodified-Since`, which Maven sends to go on with an interrupted download */
  static #preconditions(request: Request, { etag, modified }: RegistryFile): boolean {
    const match = request.get('if-match');

    return match === undefined
      ? !(RegistryDownload.#seconds(modified) > Date.parse(request.get('if-unmodified-since') ?? ''))
      : match.split(',').some(tag => ['*', `"${etag}"`].includes(tag.trim()));
  }

  /** `If-Range`: whether the part the client has is of the file as it is now */
  static #sameSince(request: Request, { etag, modified }: RegistryFile): boolean {
    const since = request.get('if-range');

    return since === undefined || since === `"${etag}"` || Date.parse(since) === RegistryDownload.#seconds(modified);
  }

  /** The time as HTTP dates have it: whole seconds */
  static #seconds(date: Date): number {
    return Math.floor(date.getTime() / 1000) * 1000;
  }
}
