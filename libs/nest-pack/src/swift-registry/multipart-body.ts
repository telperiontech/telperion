import { ByteLimitError } from '@telperion/js-utils/bytes/collect-bytes';

import { SwiftRegistryError } from './swift-registry-error';

/**
 * A part of a {@link MultipartBody}
 */
export interface MultipartPart {
  /** The `name` of its `Content-Disposition` */
  name: string;

  /**
   * Its content as it arrives, to be read before the next part
   *
   * @param limit The most bytes it may have; more fail with a `ByteLimitError`
   */
  content: (limit: number) => AsyncIterable<Buffer>;
}

/**
 * Reads a `multipart/form-data` body as a stream: a part after the other, none of it kept in memory. It reads what
 * clients write, and refuses what could be read in two ways: text around the parts, folded or repeated headers, a
 * transfer encoding.
 *
 * Internal to this entry point: not exported.
 */
export class MultipartBody {
  static readonly #BOUNDARY = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]{1,70})"|([^\s";,]{1,70}))\s*$/i;
  static readonly #BOUNDARY_TEXT = /^[0-9A-Za-z'()+_,./:=? -]*[0-9A-Za-z'()+_,./:=?-]$/;
  static readonly #HEADER = /^([A-Za-z0-9-]+):[ \t]*([\x20-\x7e\t]*)$/;
  static readonly #DISPOSITION = /^form-data;\s*name="?([A-Za-z0-9-]+)"?(?:;\s*filename="[^"]*")?$/i;
  static readonly #PLAIN = /^(?:binary|8bit|7bit)$/i;
  static readonly #MAX_HEADER_BYTES = 8 * 1024;

  readonly #chunks: AsyncIterator<Buffer>;
  readonly #delimiter: Buffer;
  /** What arrived and is not read yet. The first delimiter has no line before it, unlike the others */
  #rest = Buffer.from('\r\n');

  private constructor(body: AsyncIterable<Buffer>, boundary: string) {
    this.#chunks = body[Symbol.asyncIterator]();
    this.#delimiter = Buffer.from(`\r\n--${boundary}`);
  }

  /**
   * @param contentType The `Content-Type` of the request
   * @param body Its body
   * @returns The parts, in order
   * @throws {SwiftRegistryError} **415** for another type of body, **400** for one that is not well-formed
   */
  static async *parts(contentType: string | undefined, body: AsyncIterable<Buffer>): AsyncGenerator<MultipartPart, void, undefined> {
    const [, quoted, plain] = MultipartBody.#BOUNDARY.exec(contentType ?? '') ?? [];
    const boundary = quoted ?? plain ?? '';

    if (!MultipartBody.#BOUNDARY_TEXT.test(boundary)) {
      throw new SwiftRegistryError(415, 'A release is published as multipart/form-data');
    }

    const multipart = new MultipartBody(body, boundary);

    try {
      yield* multipart.#parts();
    } finally {
      // Releases the request, so that the rest of a refused one can be read away
      await multipart.#chunks.return?.();
    }
  }

  static #malformed(reason: string): SwiftRegistryError {
    return SwiftRegistryError.badRequest(`The multipart body is not well-formed: ${reason}`);
  }

  static #nameOf(text: string): string {
    const headers = text.split('\r\n').map(line => MultipartBody.#HEADER.exec(line) ?? []);
    const names = headers.map(([, name = '']) => name.toLowerCase());
    const valueOf = (name: string) => headers[names.indexOf(name)]?.[2]?.trim();
    const name = MultipartBody.#DISPOSITION.exec(valueOf('content-disposition') ?? '')?.[1];

    if (!name || names.includes('') || new Set(names).size !== names.length) {
      throw MultipartBody.#malformed('the headers of a part');
    }

    if (!MultipartBody.#PLAIN.test(valueOf('content-transfer-encoding') ?? 'binary')) {
      throw SwiftRegistryError.badRequest(`The ${name} part has to be sent as binary, without a transfer encoding`);
    }

    return name;
  }

  async *#parts(): AsyncGenerator<MultipartPart, void, undefined> {
    await this.#nothingUntil(this.#delimiter, 'text before the first part');

    while ((await this.#take(2)) === '\r\n') {
      const name = MultipartBody.#nameOf(await this.#text('\r\n\r\n', MultipartBody.#MAX_HEADER_BYTES));
      const state = { read: false };

      yield {
        name,
        content: limit => {
          state.read = true;

          return this.#until(this.#delimiter, limit);
        },
      };

      if (!state.read) {
        throw new Error(`The ${name} part was not read`);
      }
    }
    await this.#end();
  }

  /** What is there until a delimiter, which is taken too */
  async *#until(delimiter: Buffer, limit: number): AsyncGenerator<Buffer, void, undefined> {
    const meter = { size: 0 };
    const measured = (content: Buffer) => {
      meter.size += content.length;

      if (meter.size > limit) {
        throw new ByteLimitError(limit);
      }

      return content;
    };

    for (let at = this.#rest.indexOf(delimiter); ; at = this.#rest.indexOf(delimiter)) {
      if (at >= 0) {
        const content = measured(this.#rest.subarray(0, at));
        this.#rest = this.#rest.subarray(at + delimiter.length);
        yield content;

        return;
      }

      // The end of what arrived can be the beginning of the delimiter
      const certain = Math.max(0, this.#rest.length - delimiter.length + 1);
      const content = measured(this.#rest.subarray(0, certain));
      this.#rest = this.#rest.subarray(certain);

      if (content.length) {
        yield content;
      }
      await this.#more();
    }
  }

  async #text(delimiter: string, limit: number): Promise<string> {
    const chunks: Buffer[] = [];

    for await (const chunk of this.#until(Buffer.from(delimiter), limit)) {
      chunks.push(chunk);
    }

    return Buffer.concat(chunks).toString('latin1');
  }

  async #nothingUntil(delimiter: Buffer, reason: string): Promise<void> {
    for await (const chunk of this.#until(delimiter, Infinity)) {
      if (chunk.length) {
        throw MultipartBody.#malformed(reason);
      }
    }
  }

  async #take(length: number): Promise<string> {
    while (this.#rest.length < length) {
      await this.#more();
    }

    const taken = this.#rest.subarray(0, length).toString('latin1');
    this.#rest = this.#rest.subarray(length);

    if (!['\r\n', '--'].includes(taken)) {
      throw MultipartBody.#malformed('a boundary');
    }

    return taken;
  }

  /** The body ends after the last boundary, with or without a line break */
  async #end(): Promise<void> {
    const ending = { text: this.#rest.toString('latin1') };

    for (let next = await this.#chunks.next(); !next.done && ending.text.length <= 2; next = await this.#chunks.next()) {
      ending.text += next.value.toString('latin1');
    }

    if (!['', '\r\n'].includes(ending.text)) {
      throw MultipartBody.#malformed('text after the last part');
    }
  }

  async #more(): Promise<void> {
    const { done, value } = await this.#chunks.next();

    if (done) {
      throw MultipartBody.#malformed('it ends in the middle');
    }
    this.#rest = Buffer.concat([this.#rest, value]);
  }
}
