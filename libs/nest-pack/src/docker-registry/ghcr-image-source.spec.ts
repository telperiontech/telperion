import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

import { GhcrImageSource } from './ghcr-image-source';

const TOKEN = 'ghp_product-token';
const DIGEST = `sha256:${'a'.repeat(64)}`;
const SIGNED = 'https://blobs.example.com/layer?sig=signature';

type Answer = (request: IncomingMessage, response: ServerResponse) => void;

/** A registry that behaves as GitHub's: a token per repository, signed links for blobs, tags in pages */
class FakeGhcr {
  readonly requests: { url: string; authorization?: string; accept?: string; method?: string }[] = [];
  /** Answers of a test instead of the usual ones, by the beginning of the URL */
  readonly instead = new Map<string, Answer>();
  accepted = 1;
  #issued = 0;
  #server!: Server;

  async listen(): Promise<string> {
    this.#server = createServer((request, response) => this.#answer(request, response));
    await new Promise<void>(resolve => this.#server.listen(0, '127.0.0.1', resolve));

    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  close(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }

  count(prefix: string): number {
    return this.requests.filter(({ url }) => url.startsWith(prefix)).length;
  }

  #answer(request: IncomingMessage, response: ServerResponse): void {
    const { url = '', method, headers } = request;
    this.requests.push({ url, method, authorization: headers.authorization, accept: headers.accept });

    const instead = [...this.instead].find(([prefix]) => url.startsWith(prefix))?.[1];
    const usual: [string, Answer][] = [
      ['/token', () => response.end(JSON.stringify({ token: `short-${++this.#issued}` }))],
      ['/v2/acme-corp/server/tags/list?last', () => response.end(JSON.stringify({ tags: ['2'] }))],
      ['/v2/acme-corp/server/tags/list', () => response.setHeader('link', '</v2/acme-corp/server/tags/list?last=1&n=1000>; rel="next"').end(JSON.stringify({ tags: ['1'] }))],
      ['/v2/acme-corp/server/manifests/1.0.0', () => response.setHeader('content-type', 'application/vnd.oci.image.index.v1+json').end('{"a":1}')],
      ['/v2/acme-corp/server/blobs/', () => response.writeHead(307, { location: SIGNED }).end()],
      ['', () => response.writeHead(404).end()],
    ];
    const allowed = url.startsWith('/token') || headers.authorization === `Bearer short-${Math.max(this.accepted, this.#issued)}`;

    (instead ?? (allowed ? usual.find(([prefix]) => url.startsWith(prefix))?.[1] : () => response.writeHead(403).end()))?.(request, response);
  }
}

describe('GhcrImageSource', () => {
  let ghcr: FakeGhcr;
  let url: string;
  let source: GhcrImageSource;
  const signal = new AbortController().signal;
  const manifest = (reference = '1.0.0') => source.manifest({ repository: 'acme-corp/server', reference, accept: 'application/vnd.oci.image.index.v1+json' });
  const blob = () => source.blob({ repository: 'acme-corp/server', digest: DIGEST, method: 'GET', signal });

  beforeEach(async () => {
    ghcr = new FakeGhcr();
    url = await ghcr.listen();
    source = new GhcrImageSource({ token: TOKEN, url, timeout: 300 });
  });

  afterEach(() => ghcr.close());

  it('reads a manifest with a token for its repository, passing the accepted formats on', async () => {
    expect(await manifest()).toEqual({ content: new Uint8Array(Buffer.from('{"a":1}')), mediaType: 'application/vnd.oci.image.index.v1+json' });
    expect(ghcr.requests).toMatchObject([
      { url: `/token?service=${new URL(url).host}&scope=repository:acme-corp/server:pull`, authorization: `Basic ${Buffer.from(`token:${TOKEN}`).toString('base64')}` },
      { url: '/v2/acme-corp/server/manifests/1.0.0', authorization: 'Bearer short-1', accept: 'application/vnd.oci.image.index.v1+json' },
    ]);
  });

  it('reads public images without a token of the product', async () => {
    source = new GhcrImageSource({ url, token: '' });

    expect(await manifest()).toBeDefined();
    expect(ghcr.requests[0]?.authorization).toBeUndefined();
  });

  it('keeps the token of a repository until it ends', async () => {
    await Promise.all([manifest(), blob()]);
    await manifest();
    expect(ghcr.count('/token')).toBe(1);

    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    await manifest();
    expect(ghcr.count('/token')).toBe(2);
    vi.restoreAllMocks();
  });

  it('asks once more with a new token when the kept one is refused', async () => {
    await manifest();
    ghcr.accepted = 2;

    expect(await manifest()).toBeDefined();
    expect(ghcr.count('/token')).toBe(2);
  });

  it('hands on the signed link of a blob without following it', async () => {
    expect(await blob()).toEqual({ kind: 'redirect', location: SIGNED });
  });

  it('streams a blob the registry answers with its content', async () => {
    ghcr.instead.set('/v2/acme-corp/server/blobs/', (_, response) => response.setHeader('content-length', '5').end('layer'));

    const answer = await blob();

    expect(answer).toMatchObject({ kind: 'content', size: 5 });
    expect(answer?.kind === 'content' && (await text(answer.body))).toBe('layer');
  });

  it('reads all pages of tags, and only from its own host', async () => {
    expect(await source.tags('acme-corp/server')).toEqual(['1', '2']);

    ghcr.requests.splice(0);
    ghcr.instead.set('/v2/acme-corp/server/tags/list?n', (_, response) => response.setHeader('link', '<https://elsewhere.example.com/v2/acme-corp/server/tags/list?last=1>; rel="next"').end('{"tags":["1"]}'));
    expect(await source.tags('acme-corp/server')).toEqual(['1', '2']);
    expect(ghcr.count('/v2/acme-corp/server/tags/list?last')).toBe(1);
  });

  it('finds nothing for 404', async () => {
    expect(await manifest('9.9.9')).toBeUndefined();
    expect(await source.tags('acme-corp/other')).toEqual([]);
  });

  it.each([
    [429, 429, 7],
    [503, 503, 7],
    [500, 502, 7],
  ])('tells a %i of the registry as %i, never as not found', async (answered, status, retryAfter) => {
    ghcr.instead.set('/v2/', (_, response) => response.writeHead(answered, { 'retry-after': String(retryAfter) }).end());

    await expect(manifest()).rejects.toMatchObject({ name: 'ImageSourceError', status, retryAfter });
  });

  it('tells a refused token of the product as 502', async () => {
    ghcr.instead.set('/token', (_, response) => response.writeHead(403).end());
    await expect(manifest()).rejects.toMatchObject({ status: 502, message: expect.stringContaining('refuses to read acme-corp/server') });

    ghcr.instead.clear();
    ghcr.accepted = Infinity;
    await expect(manifest()).rejects.toMatchObject({ status: 502, message: expect.stringContaining('refuses to read acme-corp/server') });
  });

  it('gives up after the timeout, also within an answer', async () => {
    ghcr.instead.set('/v2/', (_, response) => void response.write('{'));
    await expect(manifest()).rejects.toMatchObject({ status: 503, message: 'The image source did not answer in time' });

    ghcr.instead.set('/token', () => undefined);
    await expect(new GhcrImageSource({ url, timeout: 50 }).tags('acme-corp/server')).rejects.toMatchObject({ status: 503 });
  });

  it('does not cut a layer off that takes longer than the timeout', async () => {
    ghcr.instead.set('/v2/acme-corp/server/blobs/', (_, response) => {
      response.write('lay');
      setTimeout(() => response.end('er'), 400);
    });

    const answer = await blob();

    expect(answer?.kind === 'content' && (await text(answer.body))).toBe('layer');
  });

  it('tells an unreachable registry as 502', async () => {
    ghcr.close();

    await expect(manifest()).rejects.toMatchObject({ status: 502, message: expect.stringContaining('ECONNREFUSED') });
  });

  it('refuses a manifest above 4 MiB', async () => {
    ghcr.instead.set('/v2/', (_, response) => response.end(Buffer.alloc(4 * 1024 * 1024 + 1)));

    await expect(manifest()).rejects.toMatchObject({ status: 502 });
  });
});
