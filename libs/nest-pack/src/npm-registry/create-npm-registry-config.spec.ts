import { type INestApplication, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createNpmRegistry } from './create-npm-registry';
import { MemoryArtifactStorage, MemoryNpmPackageStore } from './testing';

/** The app's config, as a product reads it from its environment */
@Injectable()
class Config {
  readonly values = {
    publisher: 'acme-publisher',
    realm: 'acme',
    missing: 'Add your Acme token to .npmrc',
    maxPublishBytes: 100,
    attempts: 2,
  };
}

/** A storage whose volume went read-only */
class ReadOnlyArtifactStorage extends MemoryArtifactStorage {
  override checkWritable(): Promise<void> {
    return Promise.reject(new Error('EROFS: read-only file system'));
  }
}

const NpmRegistry = createNpmRegistry({
  inject: [Config],
  // fetch can't set a Host header, so the registry serves the host the test calls
  url: () => 'http://127.0.0.1/npm/',
  scopes: ['@acme'],
  publishToken: () => 'p'.repeat(32),
  authenticate: () => undefined,
  username: () => 'nobody',
  store: () => new MemoryNpmPackageStore(),
  artifacts: () => new ReadOnlyArtifactStorage(),
  publisher: (config: Config) => config.values.publisher,
  realm: (config: Config) => config.values.realm,
  unauthorized: (config: Config) => ({ missing: config.values.missing }),
  maxPublishBytes: (config: Config) => config.values.maxPublishBytes,
  lockout: (config: Config) => ({ attempts: config.values.attempts }),
});

@Module({ providers: [Config, NpmRegistry] })
class AppModule {}

describe('createNpmRegistry with options read from the providers', () => {
  let app: INestApplication;
  let base: string;
  const call = (path: string, init: RequestInit & { ip?: string } = {}) =>
    fetch(`${base}/npm/${path}`, { ...init, headers: { 'x-forwarded-for': init.ip ?? '10.0.0.1', ...init.headers } });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testing.createNestApplication({ logger: false });
    (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set('trust proxy', true);
    app.use(NpmRegistry.handler(app));
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  it('shows the configured publisher name', async () => {
    expect(await (await call('-/whoami', { headers: bearer('p'.repeat(32)) })).json()).toEqual({ username: 'acme-publisher' });
  });

  it('answers 401 with the configured realm and message, keeping the default of a message left out', async () => {
    const missing = await call('-/whoami', { ip: '10.0.0.2' });
    const invalid = await call('-/whoami', { ip: '10.0.0.2', headers: bearer('unknown') });

    expect(missing.status).toBe(401);
    expect(missing.headers.get('www-authenticate')).toBe('Bearer realm="acme"');
    expect(await missing.json()).toEqual({ error: 'Add your Acme token to .npmrc' });
    expect(await invalid.json()).toEqual({ error: createNpmRegistry.UNAUTHORIZED.invalid });
  });

  it('refuses a publish body above the configured size', async () => {
    const answer = await call('@acme%2fsdk', { method: 'PUT', headers: { ...bearer('p'.repeat(32)), 'content-type': 'application/json' }, body: JSON.stringify({ padding: 'x'.repeat(200) }) });

    expect(answer.status).toBe(413);
  });

  it('locks an IP out after the configured attempts', async () => {
    const attempt = () => call('-/whoami', { ip: '10.0.0.3', headers: bearer('guess') });

    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it('tells a health check that the storage is not writable', async () => {
    await expect(app.get(NpmRegistry).checkWritable()).rejects.toThrow('EROFS');
  });
});
