import { request as httpRequest } from 'node:http';
import type { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';

/** What a request is answered with */
export interface Answer {
  status: number;
  reason: string;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
  text: string;
}

/** How a request is sent */
export interface CallOptions {
  token?: string;
  host?: string;
  ip?: string;
  headers?: Record<string, string>;
  body?: string | Buffer | Readable;
}

/** A client of a registry that runs in a test */
export class RegistryClient {
  static #count = 0;
  /** Each is its own client, so the lockout of one does not reach the others */
  readonly #ip = `10.0.0.${++RegistryClient.#count}`;

  constructor(
    private readonly port: number,
    private readonly host: string,
  ) {}

  static basic(token: string): string {
    return `Basic ${Buffer.from(`any:${token}`).toString('base64')}`;
  }

  /** Sends a request with a Host header of its own (fetch does not allow one) and its path as it is */
  call(method: string, path: string, { token, host = this.host, ip = this.#ip, headers = {}, body }: CallOptions = {}): Promise<Answer> {
    return new Promise((resolve, reject) => {
      const content = typeof body === 'string' ? Buffer.from(body) : body;
      const request = httpRequest(
        {
          host: '127.0.0.1',
          port: this.port,
          method,
          path,
          headers: {
            host,
            'x-forwarded-for': ip,
            ...(token ? { authorization: RegistryClient.basic(token) } : {}),
            ...(Buffer.isBuffer(content) ? { 'content-length': String(content.length) } : {}),
            ...headers,
          },
        },
        response =>
          void buffer(response)
            .then(answer => resolve({ status: response.statusCode ?? 0, reason: response.statusMessage ?? '', headers: response.headers, body: answer, text: answer.toString('utf8') }), reject)
            // An answer can come before the upload is sent: nobody is interested in the rest
            .finally(() => request.destroy()),
      );
      request.on('error', reject);

      if (content && !Buffer.isBuffer(content)) {
        content.pipe(request);

        return;
      }
      request.end(content);
    });
  }
}
