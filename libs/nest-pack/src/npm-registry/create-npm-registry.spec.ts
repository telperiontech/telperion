import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';

import { Controller, Get, type INestApplication, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createNpmRegistry } from './create-npm-registry';
import { NpmRegistryError } from './npm-registry-error';
import { MemoryArtifactStorage, MemoryNpmPackageStore } from './testing';

interface Customer {
  id: string;
  packages: readonly string[];
}

const PUBLISH_TOKEN = 'p'.repeat(32);

/** The customers' tokens and their downloads */
@Injectable()
class Customers {
  readonly downloads: unknown[] = [];
  readonly store = new MemoryNpmPackageStore();
  readonly artifacts = new MemoryArtifactStorage();
  failDownloads = false;
  private readonly tokens: Record<string, Customer> = {
    'token-a': { id: 'a', packages: ['@acme/sdk', '@acme/cli'] },
    'token-b': { id: 'b', packages: ['@acme/cli'] },
  };

  find(token: string): Customer | undefined {
    return this.tokens[token];
  }

  record(download: unknown): void {
    if (this.failDownloads) {
      throw new Error('database down');
    }
    this.downloads.push(download);
  }
}

const NpmRegistry = createNpmRegistry({
  inject: [Customers],
  url: () => 'http://npm.example.com/',
  scopes: ['@acme', '@acme.labs'],
  publishToken: () => PUBLISH_TOKEN,
  authenticate: (token, _client, customers: Customers) => customers.find(token),
  canRead: (customer, name) => customer.packages.includes(name),
  username: customer => `customer-${customer.id}`,
  store: (customers: Customers) => customers.store,
  artifacts: (customers: Customers) => customers.artifacts,
  downloaded: (download, customers: Customers) => customers.record(download),
  realm: 'acme',
  maxPublishBytes: 64 * 1024,
  lockout: { attempts: 3 },
});

@Controller('api')
class ApiController {
  @Get()
  api() {
    return { api: true };
  }
}

@Module({ controllers: [ApiController], providers: [Customers, NpmRegistry] })
class AppModule {}

interface Answer {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
  json: unknown;
}

const tarballOf = (text: string) => Buffer.from(`tarball of ${text}`);
/** The body `npm publish` sends for one version */
const publishBody = (name: string, version: string, extra: Record<string, unknown> = {}) => {
  const tarball = tarballOf(`${name}@${version}`);

  return {
    _id: name,
    name,
    'dist-tags': { latest: version },
    versions: {
      [version]: { name, version, main: 'index.js', dist: { shasum: createHash('sha1').update(tarball).digest('hex'), tarball: 'http://ignored/' } },
    },
    _attachments: { [`${name}-${version}.tgz`]: { content_type: 'application/octet-stream', data: tarball.toString('base64'), length: tarball.length } },
    ...extra,
  };
};

describe('createNpmRegistry', () => {
  let app: INestApplication;
  let port: number;
  let customers: Customers;
  let ip = 0;
  /** A request with a Host header of its own (fetch does not allow one) */
  const call = (method: string, path: string, options: { token?: string; host?: string; body?: unknown; headers?: Record<string, string>; ip?: string } = {}) =>
    new Promise<Answer>((resolve, reject) => {
      const body = options.body === undefined ? undefined : Buffer.from(JSON.stringify(options.body));
      const request = httpRequest(
        {
          host: '127.0.0.1',
          port,
          method,
          path,
          headers: {
            host: options.host ?? 'npm.example.com',
            // Each test is its own client, so the lockout of one does not reach the others
            'x-forwarded-for': options.ip ?? `10.0.0.${ip}`,
            ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
            ...(body ? { 'content-type': 'application/json', 'content-length': String(body.length) } : {}),
            ...options.headers,
          },
        },
        response => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => {
            const content = Buffer.concat(chunks);
            const json = /json/.test(String(response.headers['content-type'])) && content.length ? (JSON.parse(content.toString('utf8')) as unknown) : undefined;
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body: content, json });
          });
        },
      );
      request.on('error', reject);
      request.end(body);
    });
  const publish = (name: string, version: string, extra?: Record<string, unknown>) => call('PUT', `/${name.replace('/', '%2f')}`, { token: PUBLISH_TOKEN, body: publishBody(name, version, extra) });

  beforeAll(async () => {
    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testing.createNestApplication({ logger: false });
    (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set('trust proxy', true);
    // Before init, so before Nest's body parsers
    app.use(NpmRegistry.handler(app));
    await app.listen(0, '127.0.0.1');
    port = Number(new URL(await app.getUrl()).port);
    customers = app.get(Customers);

    expect((await publish('@acme/sdk', '1.0.0')).status).toBe(201);
    expect((await publish('@acme/sdk', '1.1.0-beta.1', { 'dist-tags': { next: '1.1.0-beta.1' } })).status).toBe(201);
    expect((await publish('@acme/cli', '2.0.0')).status).toBe(201);
  });

  beforeEach(() => void ip++);

  afterAll(() => app.close());

  it('passes requests for other hosts through to the app', async () => {
    expect(await call('GET', '/api', { host: 'api.example.com' })).toMatchObject({ status: 200, json: { api: true } });
    expect(await call('GET', '/api')).toMatchObject({ status: 404, json: { error: 'Not found' } });
  });

  it('answers ping without a token', async () => {
    expect(await call('GET', '/-/ping')).toMatchObject({ status: 200, json: {} });
  });

  it('answers whoami for readers and the publisher', async () => {
    expect(await call('GET', '/-/whoami', { token: 'token-a' })).toMatchObject({ status: 200, json: { username: 'customer-a' } });
    expect(await call('GET', '/-/whoami', { token: PUBLISH_TOKEN })).toMatchObject({ status: 200, json: { username: 'publisher' } });
  });

  it('reads the token from Basic, as the password or else the user name', async () => {
    const basic = (value: string) => ({ authorization: `Basic ${Buffer.from(value).toString('base64')}` });

    expect(await call('GET', '/-/whoami', { headers: basic('user:token-a') })).toMatchObject({ json: { username: 'customer-a' } });
    expect(await call('GET', '/-/whoami', { headers: basic('token-b:') })).toMatchObject({ json: { username: 'customer-b' } });
  });

  it('answers 401 with a challenge without a token or for an unknown one', async () => {
    const missing = await call('GET', '/@acme/sdk');
    const unknown = await call('GET', '/@acme/sdk', { token: 'nope' });

    expect(missing).toMatchObject({ status: 401, json: { error: 'Authentication required: add your token to .npmrc' } });
    expect(missing.headers['www-authenticate']).toBe('Bearer realm="acme"');
    expect(unknown).toMatchObject({ status: 401, json: { error: 'Invalid, revoked or expired token' } });
  });

  it('locks an IP out after too many failed sign-ins', async () => {
    await Promise.all([1, 2, 3].map(() => call('GET', '/-/whoami', { token: 'nope' })));

    const locked = await call('GET', '/-/whoami', { token: 'token-a' });

    expect(locked).toMatchObject({ status: 429, json: { error: 'Too many failed authentication attempts' } });
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    expect(await call('GET', '/-/whoami', { token: 'token-a', ip: '10.1.0.1' })).toMatchObject({ status: 200 });
  });

  it('serves the packument with the tarball URLs of the registry', async () => {
    const answer = await call('GET', '/@acme%2fsdk', { token: 'token-a' });

    expect(answer).toMatchObject({
      status: 200,
      json: {
        _id: '@acme/sdk',
        name: '@acme/sdk',
        'dist-tags': { latest: '1.0.0', next: '1.1.0-beta.1' },
        versions: {
          '1.0.0': { _id: '@acme/sdk@1.0.0', name: '@acme/sdk', version: '1.0.0', main: 'index.js', dist: { tarball: 'http://npm.example.com/@acme/sdk/-/sdk-1.0.0.tgz' } },
          '1.1.0-beta.1': { version: '1.1.0-beta.1' },
        },
        time: { created: expect.any(String), modified: expect.any(String), '1.0.0': expect.any(String) },
      },
    });
    expect(answer.headers['cache-control']).toBe('private, max-age=0');
    expect(await call('GET', '/@acme/sdk', { token: 'token-a', headers: { 'if-none-match': String(answer.headers['etag']) } })).toMatchObject({ status: 304 });
  });

  it('answers 404 for packages a reader may not read, of other scopes, or unknown', async () => {
    expect(await call('GET', '/@acme/sdk', { token: 'token-b' })).toMatchObject({ status: 404, json: { error: 'Not found' } });
    expect(await call('GET', '/@other/sdk', { token: PUBLISH_TOKEN })).toMatchObject({ status: 404 });
    expect(await call('GET', '/@acme/missing', { token: PUBLISH_TOKEN })).toMatchObject({ status: 404, json: { error: "Package '@acme/missing' not found" } });
  });

  it('serves tarballs and records the downloads of readers', async () => {
    customers.downloads.splice(0);

    const answer = await call('GET', '/@acme/sdk/-/sdk-1.0.0.tgz', { token: 'token-a', headers: { 'user-agent': 'npm/10' } });

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual(tarballOf('@acme/sdk@1.0.0'));
    expect(answer.headers['content-type']).toBe('application/octet-stream');
    expect(customers.downloads).toEqual([{ name: '@acme/sdk', version: '1.0.0', reader: { id: 'a', packages: ['@acme/sdk', '@acme/cli'] }, ip: `10.0.0.${ip}`, userAgent: 'npm/10' }]);

    expect((await call('GET', '/@acme/sdk/-/sdk-1.0.0.tgz', { token: PUBLISH_TOKEN })).status).toBe(200);
    expect(customers.downloads).toHaveLength(1);
  });

  it('serves the tarball when the download is not recorded', async () => {
    customers.failDownloads = true;

    expect((await call('GET', '/@acme/cli/-/cli-2.0.0.tgz', { token: 'token-b' })).status).toBe(200);
    customers.failDownloads = false;
  });

  it.each(['sdk-9.9.9.tgz', 'sdk-1.0.0.zip', 'cli-1.0.0.tgz', 'sdk-x.tgz'])('answers 404 for the tarball %s', async file => {
    expect(await call('GET', `/@acme/sdk/-/${file}`, { token: 'token-a' })).toMatchObject({ status: 404 });
  });

  it('answers 404 when the tarball is missing from storage', async () => {
    const file = customers.artifacts.files.get('npm/@acme/cli/cli-2.0.0.tgz');
    customers.artifacts.files.delete('npm/@acme/cli/cli-2.0.0.tgz');

    expect(await call('GET', '/@acme/cli/-/cli-2.0.0.tgz', { token: 'token-a' })).toMatchObject({ status: 404, json: { error: '@acme/cli@2.0.0 is not available' } });
    customers.artifacts.files.set('npm/@acme/cli/cli-2.0.0.tgz', file as Buffer);
  });

  it('keeps published versions immutable', async () => {
    expect(await publish('@acme/sdk', '1.0.0')).toMatchObject({ status: 409, json: { error: '@acme/sdk@1.0.0 already exists; published versions are immutable' } });
    expect(await call('DELETE', '/@acme/sdk/-rev/1', { token: PUBLISH_TOKEN })).toMatchObject({ status: 404 });
    expect(await call('DELETE', '/@acme/sdk', { token: PUBLISH_TOKEN })).toMatchObject({ status: 405 });
  });

  it('publishes concurrent versions one at a time, only one of the same version', async () => {
    const answers = await Promise.all([publish('@acme/cli', '3.0.0'), publish('@acme/cli', '3.0.0'), publish('@acme/cli', '3.0.1')]);

    expect(answers.map(({ status }) => status).sort()).toEqual([201, 201, 409]);
    expect((await customers.store.versions('@acme/cli')).map(({ version }) => version)).toEqual(['2.0.0', '3.0.0', '3.0.1']);
  });

  it('removes the tarball when the version is not recorded', async () => {
    const addVersion = vi.spyOn(customers.store, 'addVersion').mockRejectedValueOnce(new Error('database down'));

    expect(await publish('@acme/cli', '4.0.0')).toMatchObject({ status: 500, json: { error: 'Internal registry error' } });
    expect(customers.artifacts.files.has('npm/@acme/cli/cli-4.0.0.tgz')).toBe(false);
    addVersion.mockRestore();
  });

  it('lets only the publish token publish, and only packages of its scopes', async () => {
    expect(await call('PUT', '/@acme%2fnew', { token: 'token-a', body: publishBody('@acme/new', '1.0.0') })).toMatchObject({ status: 403, json: { error: 'This token cannot publish packages' } });
    expect(await call('PUT', '/@other%2fnew', { token: PUBLISH_TOKEN, body: publishBody('@other/new', '1.0.0') })).toMatchObject({
      status: 400,
      json: { error: 'Only @acme, @acme.labs packages can be published here' },
    });
    expect(await publish('@acme.labs/new', '0.1.0')).toMatchObject({ status: 201 });
  });

  it('refuses publish bodies that do not match', async () => {
    expect(await publish('@acme/cli', '5.0.0', { name: '@acme/other' })).toMatchObject({ status: 400, json: { error: 'Package name does not match the URL (@acme/cli)' } });
    expect(await call('PUT', '/@acme/cli', { token: PUBLISH_TOKEN, body: { ...publishBody('@acme/cli', '5.0.0'), _attachments: {} } })).toMatchObject({
      status: 400,
      json: { error: 'Exactly one tarball must be attached' },
    });
    expect(await call('PUT', '/@acme/cli', { token: PUBLISH_TOKEN, headers: { 'content-type': 'application/json' }, body: 'x'.repeat(70 * 1024) })).toMatchObject({
      status: 413,
      json: { error: 'Request body is too large' },
    });
  });

  it('lists, sets and removes dist-tags', async () => {
    expect(await call('GET', '/-/package/@acme%2fsdk/dist-tags', { token: 'token-a' })).toMatchObject({ status: 200, json: { latest: '1.0.0', next: '1.1.0-beta.1' } });
    expect(await call('PUT', '/-/package/@acme%2fsdk/dist-tags/beta', { token: PUBLISH_TOKEN, body: '1.1.0-beta.1' })).toMatchObject({ status: 200, json: { ok: true } });
    expect(await call('DELETE', '/-/package/@acme%2fsdk/dist-tags/next', { token: PUBLISH_TOKEN })).toMatchObject({ status: 200 });
    expect(await customers.store.distTags('@acme/sdk')).toEqual({ latest: '1.0.0', beta: '1.1.0-beta.1' });
  });

  it('refuses dist-tag changes the registry does not accept', async () => {
    expect(await call('PUT', '/-/package/@acme/sdk/dist-tags/beta', { token: 'token-a', body: '1.0.0' })).toMatchObject({ status: 403 });
    expect(await call('PUT', '/-/package/@acme/sdk/dist-tags/1.0.0', { token: PUBLISH_TOKEN, body: '1.0.0' })).toMatchObject({ status: 400, json: { error: "'1.0.0' is not a valid dist-tag" } });
    expect(await call('PUT', '/-/package/@acme/sdk/dist-tags/beta', { token: PUBLISH_TOKEN, body: '9.9.9' })).toMatchObject({ status: 404 });
    expect(await call('PUT', '/-/package/@acme/sdk/dist-tags/beta', { token: PUBLISH_TOKEN, body: { version: '1.0.0' } })).toMatchObject({ status: 400 });
    expect(await call('DELETE', '/-/package/@acme/sdk/dist-tags/latest', { token: PUBLISH_TOKEN })).toMatchObject({ status: 400, json: { error: "The 'latest' tag cannot be removed" } });
    expect(await call('GET', '/-/package/@acme/sdk/dist-tags/latest', { token: PUBLISH_TOKEN })).toMatchObject({ status: 405 });
  });

  it('answers 400 for a malformed URL', async () => {
    expect(await call('GET', '/@acme%E0%A4%A', { token: 'token-a' })).toMatchObject({ status: 400, json: { error: 'Malformed URL' } });
  });

  it('answers errors the callbacks throw as they are', async () => {
    vi.spyOn(customers, 'find').mockImplementationOnce(() => {
      throw new NpmRegistryError(402, 'Subscription ended');
    });

    expect(await call('GET', '/-/whoami', { token: 'token-a' })).toMatchObject({ status: 402, json: { error: 'Subscription ended' } });
  });

  it('serves a registry under a path of a shared host', async () => {
    const Shared = createNpmRegistry({
      url: () => 'http://api.example.com/npm',
      scopes: ['@acme'],
      publishToken: () => undefined,
      authenticate: () => ({ id: 'x' }),
      username: reader => reader.id,
      store: () => new MemoryNpmPackageStore(),
      artifacts: () => new MemoryArtifactStorage(),
    });
    const testing = await Test.createTestingModule({ controllers: [ApiController], providers: [Shared] }).compile();
    const shared = testing.createNestApplication({ logger: false });
    shared.use(Shared.handler(shared));
    await shared.listen(0, '127.0.0.1');

    const previous = port;
    port = Number(new URL(await shared.getUrl()).port);

    expect(await call('GET', '/npm/-/whoami', { host: 'api.example.com', token: 'any' })).toMatchObject({ status: 200, json: { username: 'x' } });
    expect(await call('GET', '/api', { host: 'api.example.com' })).toMatchObject({ status: 200, json: { api: true } });
    expect(await call('PUT', '/npm/@acme%2fsdk', { host: 'api.example.com', token: 'any', body: publishBody('@acme/sdk', '1.0.0') })).toMatchObject({ status: 403 });

    port = previous;
    await shared.close();
  });

  it('refuses a short publish token and scopes npm does not accept', async () => {
    const options = { url: () => 'http://npm.example.com/', authenticate: () => undefined, username: () => '', store: () => new MemoryNpmPackageStore(), artifacts: () => new MemoryArtifactStorage() };

    await expect(Test.createTestingModule({ providers: [createNpmRegistry({ ...options, scopes: ['@acme'], publishToken: () => 'short' })] }).compile()).rejects.toThrow('at least 32 characters');
    expect(() => createNpmRegistry({ ...options, scopes: ['acme'], publishToken: () => undefined })).toThrow("scopes such as '@acme'");
  });

  it('declares one constructor parameter per injected provider', () => {
    expect(Reflect.getMetadata('design:paramtypes', NpmRegistry)).toHaveLength(1);
  });
});
