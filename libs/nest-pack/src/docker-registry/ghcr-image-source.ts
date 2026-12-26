import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';

import { collectBytes } from '@telperion/js-utils/bytes/collect-bytes';
import { seconds } from '@telperion/js-utils/time/seconds';

import { ExpiringCache } from '../internal/expiring-cache';
import { type ImageSource, ImageSourceError, type SourceBlob, type SourceBlobRequest, type SourceManifest, type SourceManifestRequest } from './image-source';

/**
 * Options of {@link GhcrImageSource}
 */
export interface GhcrImageSourceOptions {
  /**
   * The product's GitHub token that may read the packages (`read:packages` and nothing else). Without one (`undefined`
   * or `''`), only public images are found.
   */
  token?: string;

  /**
   * The registry's address, e.g. `https://containers.github.example.com` of a GitHub Enterprise Server
   *
   * @default 'https://ghcr.io'
   */
  url?: string;

  /**
   * How long GitHub may take to answer, in milliseconds, before the client gets **503**. A layer's content is not
   * limited, only its beginning.
   *
   * @default 10 seconds
   */
  timeout?: number;
}

/** A request to the registry: its method, headers and the client it is made for */
interface GhcrRequest {
  method?: 'GET' | 'HEAD';
  accept?: string;
  signal?: AbortSignal;
}

/**
 * #### Ghcr Image Source
 *
 * Reads images from GitHub's container registry (`ghcr.io`) with one token of the product, for `createDockerRegistry`.
 * GitHub answers a layer with a signed, short-lived link to another host. The client gets that link and downloads the
 * layer there, so layers never pass through the service, and the product's token never leaves it.
 *
 * The token GitHub gives out per repository is kept until it ends. An unreachable GitHub, a timeout, a limit and a
 * refused token are an `ImageSourceError`, never "not found".
 *
 * * * *
 * Example:
 * ```typescript
 * source: (config: ConfigService) => new GhcrImageSource({ token: config.getOrThrow('GHCR_TOKEN') }),
 * images: { server: 'acme-corp/server' }, // ghcr.io/acme-corp/server
 * ```
 */
export class GhcrImageSource implements ImageSource {
  /** The largest manifest the protocol asks registries to accept: 4 MiB */
  static readonly #MAX_MANIFEST_BYTES = 4 * 1024 * 1024;
  /** The largest answer with a token or a page of tags */
  static readonly #MAX_JSON_BYTES = 4 * 1024 * 1024;
  /** How long a token lasts that doesn't tell: the protocol's default */
  static readonly #TOKEN_LASTS = 60;

  readonly #url: string;
  readonly #timeout: number;
  readonly #credentials: Record<string, string>;
  readonly #tokens = new ExpiringCache<string>();

  /**
   * @param options The product's token
   */
  constructor({ token, url = 'https://ghcr.io', timeout = seconds(10) }: GhcrImageSourceOptions = {}) {
    this.#url = new URL(url).origin;
    this.#timeout = timeout;
    // GitHub reads the token only; the user name can be anything
    this.#credentials = token ? { authorization: `Basic ${Buffer.from(`token:${token}`).toString('base64')}` } : {};
  }

  manifest({ repository, reference, accept }: SourceManifestRequest): Promise<SourceManifest | undefined> {
    return this.#ask(repository, `/v2/${repository}/manifests/${reference}`, { accept }, async response => ({
      content: await collectBytes(GhcrImageSource.#bodyOf(response), { limit: GhcrImageSource.#MAX_MANIFEST_BYTES }),
      mediaType: response.headers.get('content-type') ?? 'application/vnd.oci.image.manifest.v1+json',
    }));
  }

  blob({ repository, digest, method, signal }: SourceBlobRequest): Promise<SourceBlob | undefined> {
    return this.#ask(repository, `/v2/${repository}/blobs/${digest}`, { method, signal }, async response => {
      const location = response.headers.get('location');

      if (location) {
        // Frees the connection
        await response.body?.cancel();

        return { kind: 'redirect', location: new URL(location, this.#url).href };
      }

      return { kind: 'content', size: Number(response.headers.get('content-length')) || undefined, body: GhcrImageSource.#bodyOf(response) };
    });
  }

  tags(repository: string): Promise<readonly string[]> {
    return this.#tagsFrom(repository, `/v2/${repository}/tags/list?n=1000`);
  }

  /** The tags of a page and of all pages after it */
  async #tagsFrom(repository: string, path: string): Promise<readonly string[]> {
    const page = await this.#ask(repository, path, {}, async response => ({
      tags: (await GhcrImageSource.#json<{ tags?: string[] | null }>(response)).tags ?? [],
      next: /<([^>]+)>;\s*rel="?next"?/.exec(response.headers.get('link') ?? '')?.[1],
    }));

    return [...(page?.tags ?? []), ...(page?.next ? await this.#tagsFrom(repository, this.#ownPath(page.next)) : [])];
  }

  /** A link of the registry as a path of its own, so the token is never sent to another host */
  #ownPath(link: string): string {
    const { pathname, search } = new URL(link, this.#url);

    return `${pathname}${search}`;
  }

  /** Asks the registry with a token for the repository; once more with a new token when that one is refused */
  async #ask<T>(repository: string, path: string, request: GhcrRequest, read: (response: Response) => Promise<T>): Promise<T | undefined> {
    const ask = async (onRefused: () => Promise<T | undefined>) => {
      const token = await this.#tokenOf(repository);

      return this.#fetch(path, { ...request, authorization: `Bearer ${token}` }, async response =>
        [401, 403].includes(response.status) ? { refused: true as const } : { refused: false as const, answer: await GhcrImageSource.#answerOf(response, read) },
      ).then(result => (result.refused ? onRefused() : result.answer));
    };

    return ask(() => {
      this.#tokens.delete(repository);

      return ask(() => Promise.reject(GhcrImageSource.#refused(repository)));
    });
  }

  /** The token for reading the repository, kept a little shorter than it lasts */
  #tokenOf(repository: string): Promise<string> {
    return this.#tokens.get(repository, () =>
      this.#fetch(`/token?service=${new URL(this.#url).host}&scope=repository:${repository}:pull`, this.#credentials, async response => {
        if ([401, 403].includes(response.status)) {
          throw GhcrImageSource.#refused(repository);
        }

        const answer = await GhcrImageSource.#answerOf(response, ok => GhcrImageSource.#json<{ token?: string; access_token?: string; expires_in?: number }>(ok));
        const value = answer?.token ?? answer?.access_token;

        if (!value) {
          throw new ImageSourceError(502, 'The image source gave no token');
        }

        return { value, ttl: seconds((answer?.expires_in ?? GhcrImageSource.#TOKEN_LASTS) * 0.8) };
      }),
    );
  }

  /** Sends a request and reads its answer (for a layer: until it begins) within the timeout */
  async #fetch<T>(path: string, { method = 'GET', signal, ...headers }: GhcrRequest & { authorization?: string }, read: (response: Response) => Promise<T>): Promise<T> {
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), this.#timeout);

    try {
      return await read(
        await fetch(`${this.#url}${path}`, {
          method,
          // Layers are sent as they are: their digest is that of the compressed content
          headers: { 'accept-encoding': 'identity', ...headers },
          redirect: 'manual',
          signal: AbortSignal.any([limit.signal, signal].filter(one => one !== undefined)),
        }),
      );
    } catch (error) {
      throw GhcrImageSource.#failure(error, limit.signal.aborted);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Reads a success or a redirect; `undefined` for **404**, and an error for any other status */
  static async #answerOf<T>(response: Response, read: (response: Response) => Promise<T>): Promise<T | undefined> {
    if (response.status < 400) {
      return read(response);
    }
    // Frees the connection
    await response.body?.cancel();

    if (response.status === 404) {
      return undefined;
    }

    const status = [429, 503].find(known => known === response.status) as 429 | 503 | undefined;

    throw new ImageSourceError(status ?? 502, `The image source answered ${response.status}`, Number(response.headers.get('retry-after')) || undefined);
  }

  /** What went wrong, without the address: it can hold a signed link */
  static #failure(error: unknown, timedOut: boolean): ImageSourceError {
    if (error instanceof ImageSourceError) {
      return error;
    }

    const { code, name } = ((error as Error).cause ?? error) as { code?: string; name?: string };

    return timedOut ? new ImageSourceError(503, 'The image source did not answer in time') : new ImageSourceError(502, `The image source could not be read (${code ?? name})`);
  }

  static #refused(repository: string): ImageSourceError {
    return new ImageSourceError(502, `The image source refuses to read ${repository}: check the product's token and that the repository exists`);
  }

  static #bodyOf(response: Response): Readable {
    return response.body ? Readable.fromWeb(response.body as ReadableStream) : Readable.from([]);
  }

  static async #json<T>(response: Response): Promise<T> {
    return JSON.parse(new TextDecoder().decode(await collectBytes(GhcrImageSource.#bodyOf(response), { limit: GhcrImageSource.#MAX_JSON_BYTES }))) as T;
  }
}
