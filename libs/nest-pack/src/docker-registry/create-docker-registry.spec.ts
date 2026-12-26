import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';

import { Controller, Get, type INestApplication, Injectable, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createDockerRegistry } from './create-docker-registry';
import { DockerRegistryError } from './docker-registry-error';
import type { DockerDownload } from './docker-registry-options';
import { ImageSourceError } from './image-source';
import { MemoryImageSource } from './testing';

interface Customer {
  id: string;
  images: readonly string[];
}

const LINKS = 'https://blobs.example.com';

/** The customers' tokens and their pulls */
@Injectable()
class Customers {
  readonly source = new MemoryImageSource();
  readonly linked = new MemoryImageSource({ linkTo: LINKS });
  readonly downloads: DockerDownload<Customer>[] = [];
  readonly tokens = new Map<string, Customer>([
    ['token-a', { id: 'a', images: ['server', 'acme/worker'] }],
    ['token-b', { id: 'b', images: ['acme/worker'] }],
  ]);

  find(token: string): Customer | undefined {
    return this.tokens.get(token);
  }

  record(download: DockerDownload<Customer>): unknown {
    return this.downloads.push(download);
  }
}

const options = {
  inject: [Customers] as const,
  url: () => 'https://registry.example.com',
  source: (customers: Customers) => customers.source,
  images: { server: 'acme-corp/server', 'acme/worker': 'acme-corp/worker' },
  authenticate: (token: string, _client: unknown, customers: Customers) => customers.find(token),
  canPull: (customer: Customer, name: string) => customer.images.includes(name),
  downloaded: (download: DockerDownload<Customer>, customers: Customers) => customers.record(download),
  realm: 'acme',
  unauthorized: { invalid: 'This Acme token is not valid any more' },
  lockout: { attempts: 3 },
};
const DockerRegistry = createDockerRegistry(options);
const LinkingRegistry = createDockerRegistry({ ...options, url: () => 'https://linking.example.com', source: (customers: Customers) => customers.linked, isReleased: (tag, name) => name === 'server' && tag === 'stable' });

@Controller('v2')
class ApiController {
  @Get()
  api() {
    return { api: true };
  }
}

@Module({ controllers: [ApiController], providers: [Customers, DockerRegistry, LinkingRegistry] })
class AppModule {}

interface Answer {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

const code = ({ body }: Answer) => (JSON.parse(body) as { errors: { code: string }[] }).errors[0]?.code;

describe('createDockerRegistry', () => {
  let app: INestApplication;
  let port: number;
  let customers: Customers;
  let ip = 0;
  const image = { server: undefined as unknown as ReturnType<MemoryImageSource['add']>, development: undefined as unknown as ReturnType<MemoryImageSource['add']> };
  const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  const call = (method: string, path: string, { token = 'token-a' as string | null, host = 'registry.example.com', headers = {} as Record<string, string> } = {}) =>
    new Promise<Answer>((resolve, reject) => {
      const authorization = token === null ? {} : { authorization: `Basic ${Buffer.from(`anyone:${token}`).toString('base64')}` };

      httpRequest({ host: '127.0.0.1', port, method, path, headers: { host, 'x-forwarded-for': `10.0.0.${ip}`, ...authorization, ...headers } }, response => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks).toString('utf8') }));
      })
        .on('error', reject)
        .end();
    });

  beforeAll(async () => {
    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testing.createNestApplication();
    (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set('trust proxy', true);
    app.use(DockerRegistry.handler(app), LinkingRegistry.handler(app));
    await app.listen(0, '127.0.0.1');
    port = Number(new URL(await app.getUrl()).port);
    customers = app.get(Customers);

    image.server = customers.source.add('acme-corp/server', '1.2.3', { platforms: ['linux/amd64', 'linux/arm64'], layers: ['base', 'server'] });
    image.development = customers.source.add('acme-corp/server', 'latest', { layers: ['base', 'development'] });
    customers.source.add('acme-corp/worker', '1.0.0');
    customers.linked.add('acme-corp/server', 'stable', { layers: ['linked'] });
  });

  beforeEach(() => {
    ip++;
    logged.mockClear();
    customers.downloads.splice(0);
  });

  afterAll(() => app.close());

  it('answers only its own host', async () => {
    expect(await call('GET', '/v2', { host: 'api.example.com', token: null })).toMatchObject({ status: 200, body: '{"api":true}' });
    expect(await call('GET', '/other', { token: null })).toMatchObject({ status: 404 });
  });

  describe('signing in', () => {
    it.each(['/v2/', '/v2'])('answers %s for a valid token', async path => {
      const answer = await call('GET', path);

      expect(answer).toMatchObject({ status: 200, body: '{}' });
      expect(answer.headers['docker-distribution-api-version']).toBe('registry/2.0');
    });

    it('challenges a request without credentials, which does not count as a failed one', async () => {
      const answers = await Promise.all([1, 2, 3, 4].map(() => call('GET', '/v2/', { token: null })));

      expect(answers.map(({ status }) => status)).toEqual([401, 401, 401, 401]);
      expect(answers[0]?.headers['www-authenticate']).toBe('Basic realm="acme"');
      expect(answers[0]?.body).toBe(JSON.stringify({ errors: [{ code: 'UNAUTHORIZED', message: createDockerRegistry.UNAUTHORIZED.missing }] }));
      expect((await call('GET', '/v2/')).status).toBe(200);
    });

    it('refuses an unknown token with the message of the product, on any path', async () => {
      const answer = await call('GET', '/v2/nothing/manifests/1.0.0', { token: 'nope' });

      expect(answer.status).toBe(401);
      expect(answer.body).toContain('This Acme token is not valid any more');
    });

    it('stops with a token that ended, within a pull too', async () => {
      customers.tokens.set('ending', { id: 'c', images: ['server'] });
      expect((await call('GET', '/v2/server/manifests/1.2.3', { token: 'ending' })).status).toBe(200);
      customers.tokens.delete('ending');
      expect((await call('GET', `/v2/server/blobs/${image.server.layers[0]}`, { token: 'ending' })).status).toBe(401);
    });

    it('answers an error of the product as it is', async () => {
      vi.spyOn(customers, 'find').mockImplementationOnce(() => {
        throw new DockerRegistryError(403, 'DENIED', 'Your subscription ended on 1 May');
      });

      expect(await call('GET', '/v2/')).toMatchObject({ status: 403, body: '{"errors":[{"code":"DENIED","message":"Your subscription ended on 1 May"}]}' });
    });

    it('locks an IP out after too many failed tokens', async () => {
      await Promise.all([1, 2, 3].map(() => call('GET', '/v2/', { token: 'guess' })));

      const locked = await call('GET', '/v2/');

      expect(locked.status).toBe(429);
      expect(code(locked)).toBe('TOOMANYREQUESTS');
      expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('reading', () => {
    it('serves a manifest by tag and by digest, with the headers Docker needs', async () => {
      const byTag = await call('GET', '/v2/server/manifests/1.2.3');
      const byDigest = await call('GET', `/v2/server/manifests/${image.server.index}`);
      const head = await call('HEAD', '/v2/server/manifests/1.2.3');

      expect(byTag).toMatchObject({ status: 200, headers: { 'content-type': 'application/vnd.oci.image.index.v1+json', 'docker-content-digest': image.server.index } });
      expect(byDigest.body).toBe(byTag.body);
      expect(head).toMatchObject({ status: 200, body: '', headers: { 'content-type': 'application/vnd.oci.image.index.v1+json', 'content-length': String(byTag.body.length), 'docker-content-digest': image.server.index } });
    });

    it('passes the accepted formats on to the source', async () => {
      const manifest = vi.spyOn(customers.source, 'manifest');
      await call('GET', '/v2/server/manifests/1.2.3', { headers: { accept: 'application/vnd.oci.image.index.v1+json, */*' } });

      expect(manifest).toHaveBeenCalledWith({ repository: 'acme-corp/server', reference: '1.2.3', accept: 'application/vnd.oci.image.index.v1+json, */*' });
      manifest.mockRestore();
    });

    it('serves the content of a blob', async () => {
      const path = `/v2/server/blobs/${image.server.layers[1]}`;

      expect(await call('GET', path)).toMatchObject({ status: 200, body: 'server', headers: { 'content-length': '6', 'docker-content-digest': image.server.layers[1] } });
      expect(await call('HEAD', path)).toMatchObject({ status: 200, body: '', headers: { 'content-length': '6' } });
    });

    it('streams a blob while the source still sends it', async () => {
      const body = new Readable({ read: () => undefined });
      vi.spyOn(customers.source, 'blob').mockResolvedValueOnce({ kind: 'content', body });

      const first = new Promise<string>((resolve, reject) => {
        const headers = { host: 'registry.example.com', authorization: `Bearer token-a` };
        httpRequest({ host: '127.0.0.1', port, path: `/v2/server/blobs/${image.server.layers[0]}`, headers }, response => response.once('data', (chunk: Buffer) => (resolve(chunk.toString()), response.destroy())))
          .on('error', reject)
          .end();
      });
      body.push('first');

      expect(await first).toBe('first');
      // The client left: the source is released, and that is no error
      await vi.waitFor(() => expect(body.destroyed).toBe(true));
      expect(logged).not.toHaveBeenCalled();
    });

    it('hands on the link of a source that answers with one', async () => {
      const manifest = await call('GET', '/v2/server/manifests/stable', { host: 'linking.example.com' });
      const [platform] = (JSON.parse(manifest.body) as { manifests: { digest: string }[] }).manifests;
      const { layers } = JSON.parse((await call('GET', `/v2/server/manifests/${platform?.digest}`, { host: 'linking.example.com' })).body) as { layers: { digest: string }[] };

      expect(await call('GET', `/v2/server/blobs/${layers[0]?.digest}`, { host: 'linking.example.com' })).toMatchObject({ status: 307, body: '', headers: { location: `${LINKS}/${layers[0]?.digest}` } });
    });
  });

  describe('what is not found', () => {
    it('answers the same for an image outside the reader\'s list and one that does not exist', async () => {
      const [other, unknown] = await Promise.all(['server', 'nothing', 'constructor'].map(name => call('GET', `/v2/${name}/manifests/1.2.3`, { token: 'token-b' })));

      expect(other).toMatchObject({ status: 404 });
      expect(code(other as Answer)).toBe('NAME_UNKNOWN');
      expect(unknown?.body).toBe(other?.body);
      expect((await call('GET', '/v2/acme/worker/manifests/1.0.0', { token: 'token-b' })).status).toBe(200);
    });

    it('serves released versions only, by digest too', async () => {
      const { index, platforms, configs, layers } = image.development;
      const answers = await Promise.all([
        call('GET', '/v2/server/manifests/latest'),
        call('GET', '/v2/server/manifests/9.9.9'),
        call('GET', `/v2/server/manifests/${index}`),
        call('GET', `/v2/server/manifests/${platforms['linux/amd64']}`),
        call('GET', `/v2/server/blobs/${configs['linux/amd64']}`),
        call('HEAD', `/v2/server/blobs/${layers[1]}`),
      ]);

      expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404, 404]);
      expect(answers.slice(0, 5).map(code)).toEqual(['MANIFEST_UNKNOWN', 'MANIFEST_UNKNOWN', 'MANIFEST_UNKNOWN', 'MANIFEST_UNKNOWN', 'BLOB_UNKNOWN']);
      // A layer that a released version has too
      expect((await call('GET', `/v2/server/blobs/${layers[0]}`)).status).toBe(200);
    });

    it.each(['1.2', '1.2.3-beta.1', 'main', 'sha-1234567', '1.2.3.4'])('does not take the tag %s for a version', tag => {
      expect(createDockerRegistry.VERSION_TAG.test(tag)).toBe(false);
    });

    it('answers 404 for the parts of the protocol it does not serve', async () => {
      expect((await call('GET', `/v2/server/referrers/${image.server.index}`)).status).toBe(404);
      expect((await call('GET', '/v2/server/tags/list')).status).toBe(404);
      expect((await call('GET', '/v2/_catalog')).status).toBe(404);
    });
  });

  it.each([
    ['POST', '/v2/server/blobs/uploads/'],
    ['PUT', '/v2/server/manifests/1.2.3'],
    ['PATCH', '/v2/server/blobs/uploads/1'],
    ['DELETE', '/v2/nothing/manifests/1.2.3'],
  ])('refuses %s %s', async (method, path) => {
    const answer = await call(method, path);

    expect(answer.status).toBe(405);
    expect(code(answer)).toBe('UNSUPPORTED');
  });

  describe('a source that fails', () => {
    it.each([
      [429, 'TOOMANYREQUESTS', '12'],
      [502, 'UNAVAILABLE', undefined],
      [503, 'UNAVAILABLE', undefined],
    ] as const)('answers its %i, not 404', async (status, expected, retryAfter) => {
      vi.spyOn(customers.source, 'manifest').mockRejectedValueOnce(new ImageSourceError(status, 'internal detail', retryAfter && Number(retryAfter)));

      const answer = await call('GET', '/v2/server/manifests/1.2.3');

      expect(answer).toMatchObject({ status, headers: retryAfter ? { 'retry-after': retryAfter } : {} });
      expect(code(answer)).toBe(expected);
      expect(answer.body).not.toContain('internal detail');
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('internal detail'));
    });

    it('ends the connection when a blob breaks off', async () => {
      const body = Readable.from(
        (async function* () {
          yield await Promise.resolve(Buffer.from('half'));

          throw new Error('https://blobs.example.com/x?sig=secret broke off');
        })(),
      );
      vi.spyOn(customers.source, 'blob').mockResolvedValueOnce({ kind: 'content', size: 100, body });

      await expect(call('GET', `/v2/server/blobs/${image.server.layers[0]}`)).rejects.toThrow();
      expect(logged).toHaveBeenCalledWith(expect.stringContaining('https://blobs.example.com/x broke off'));
    });
  });

  it('keeps credentials and signed links out of the log and the answer', async () => {
    const basic = Buffer.from('anyone:token-a').toString('base64');
    vi.spyOn(customers, 'find').mockImplementationOnce(token => {
      throw new Error(`query failed for ${token} (Basic ${basic}) at https://user.example.com/a?signature=abc#x`);
    });

    const answer = await call('GET', '/v2/');

    expect(answer).toMatchObject({ status: 500, body: '{"errors":[{"code":"UNKNOWN","message":"Internal registry error"}]}' });
    expect(logged.mock.calls).toEqual([['GET /v2/ failed: query failed for [credentials] (Basic [credentials]) at https://user.example.com/a']]);
  });

  describe('recording pulls', () => {
    const pull = async (platform: string) => {
      await call('HEAD', '/v2/server/manifests/1.2.3');
      await call('GET', `/v2/server/manifests/${image.server.index}`);
      await call('GET', `/v2/server/manifests/${image.server.platforms[platform]}`);
      await call('HEAD', `/v2/server/blobs/${image.server.configs[platform]}`);

      return Promise.all([image.server.configs[platform], ...image.server.layers].map(digest => call('GET', `/v2/server/blobs/${digest}`)));
    };

    it('records a pull once, not once per layer', async () => {
      await pull('linux/arm64');

      expect(customers.downloads).toEqual([
        { name: 'server', version: '1.2.3', digest: image.server.platforms['linux/arm64'], reader: customers.tokens.get('token-a'), ip: `10.0.0.${ip}`, userAgent: undefined },
      ]);
    });

    it.each([
      ['throws', () => { throw new Error('database down'); }],
      ['rejects', () => Promise.reject(new Error('database down'))],
      ['never ends', () => new Promise(() => undefined)],
    ])('goes on when the record %s', async (_, record) => {
      vi.spyOn(customers, 'record').mockImplementationOnce(record);

      expect((await pull('linux/amd64')).map(({ status }) => status)).toEqual([200, 200, 200]);
    });
  });

  it('refuses an address with a path and names Docker does not accept', async () => {
    const create = (changed: Partial<typeof options>) => Test.createTestingModule({ providers: [Customers, createDockerRegistry({ ...options, ...changed })] }).compile();

    await expect(create({ url: () => 'https://api.example.com/docker' })).rejects.toThrow('host of its own');
    await expect(create({ images: { Server: 'acme-corp/server' } as never })).rejects.toThrow('lower case');
    await expect(create({ images: { server: 'acme-corp/../x' } as never })).rejects.toThrow('not a valid image');
  });

  it('declares one constructor parameter per injected provider', () => {
    expect(Reflect.getMetadata('design:paramtypes', DockerRegistry)).toHaveLength(1);
  });
});
