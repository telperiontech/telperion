import { Controller, Get, HttpException, HttpStatus, type INestApplication, Module, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sha256 } from '@telperion/node-utils/crypto/sha256';

import type { ApiKeyGuardOptions } from './api-key-guard-options';
import { createApiKeyGuard } from './create-api-key-guard';

interface ApiKey {
  id: string;
  tenantId: string;
  lastUsedAt: Date | null;
}

class KeysService {
  readonly byHash = new Map<string, ApiKey>();
  readonly lookups: string[] = [];

  find(hash: string): ApiKey | null {
    this.lookups.push(hash);

    return this.byHash.get(hash) ?? null;
  }
}

const KEY = 'pdk_acme_0123456789abcdefghijklmnopqrstuvwxyzABCDEFG';

/** Starts an app with `/keyed` behind a guard of the given options, and `/open` reading the entity without it */
async function start(options: ApiKeyGuardOptions<ApiKey, { headers: Record<string, string | string[] | undefined> }, [typeof KeysService]>, keys: KeysService) {
  const Guard = createApiKeyGuard(options);

  @Controller('keyed')
  @UseGuards(Guard)
  class KeyedController {
    @Get()
    keyed(@Guard.entity() key: ApiKey) {
      return { tenant: key.tenantId };
    }
  }

  @Controller('open')
  class OpenController {
    @Get()
    open(@Guard.entity() key: ApiKey) {
      return { tenant: key.tenantId };
    }
  }

  @Module({ controllers: [KeyedController, OpenController], providers: [{ provide: KeysService, useValue: keys }] })
  class AppModule {}

  const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = testing.createNestApplication({ logger: false });

  await app.listen(0, '127.0.0.1');

  const base = await app.getUrl();
  const call = (path: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { headers }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));

  return { app, call, Guard };
}

describe('createApiKeyGuard', () => {
  const keys = new KeysService();
  const touched: string[] = [];
  const options: ApiKeyGuardOptions<ApiKey, { headers: Record<string, string | string[] | undefined> }, [typeof KeysService]> = {
    inject: [KeysService],
    format: /^pdk_[a-z]+_[A-Za-z0-9]{43}$/,
    find: (hash, _request, service) => service.find(hash),
    touch: key => touched.push(key.id),
  };
  let context: Awaited<ReturnType<typeof start>>;

  beforeAll(async () => {
    keys.byHash.set(sha256(KEY, 'hex'), { id: 'key-1', tenantId: 'acme', lastUsedAt: null });
    context = await start(options, keys);
  });
  afterAll(() => context.app.close());
  beforeEach(() => {
    keys.lookups.length = 0;
    touched.length = 0;
  });

  it('lets a known key through by its SHA-256 hash, with the entity on the handler, and touches it', async () => {
    expect(await context.call('/keyed', { authorization: `Bearer ${KEY}` })).toEqual({ status: 200, body: { tenant: 'acme' } });
    expect(keys.lookups).toEqual([sha256(KEY, 'hex')]);
    await new Promise(resolve => setTimeout(resolve));
    expect(touched).toEqual(['key-1']);
  });

  it('takes the scheme in any case', async () => {
    expect(await context.call('/keyed', { authorization: `bearer ${KEY}` })).toMatchObject({ status: 200 });
  });

  it('answers 401 without a key and for an unknown key', async () => {
    expect(await context.call('/keyed')).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
    expect(await context.call('/keyed', { authorization: `Basic ${KEY}` })).toMatchObject({ status: 401 });
    expect(await context.call('/keyed', { authorization: `Bearer ${KEY.replace('A', 'B')}` })).toMatchObject({ status: 401 });
    expect(touched).toEqual([]);
  });

  it('refuses a key of another form without looking it up', async () => {
    expect(await context.call('/keyed', { authorization: 'Bearer sk_live_123' })).toMatchObject({ status: 401 });
    expect(keys.lookups).toEqual([]);
  });

  it('fails a route that reads the entity without the guard', async () => {
    expect(await context.call('/open', { authorization: `Bearer ${KEY}` })).toMatchObject({ status: 500 });
  });

  it('answers with its own refusal, takes another hash, and lets a failing touch pass the request', async () => {
    const custom = await start(
      {
        inject: [KeysService],
        hash: key => `plain:${key}`,
        find: hash => (hash === `plain:${KEY}` ? { id: 'key-2', tenantId: 'globex', lastUsedAt: null } : null),
        touch: () => Promise.reject(new Error('database is down')),
        unauthorized: () => new HttpException({ code: 'invalid_api_key' }, HttpStatus.UNAUTHORIZED),
      },
      keys,
    );

    expect(await custom.call('/keyed', { authorization: `Bearer ${KEY}` })).toEqual({ status: 200, body: { tenant: 'globex' } });
    expect(await custom.call('/keyed', { authorization: 'Bearer other' })).toEqual({ status: 401, body: { code: 'invalid_api_key' } });
    await custom.app.close();
  });

  it('keeps the entity for entityOf only on requests it let through', () => {
    expect(context.Guard.entityOf({})).toBeUndefined();
  });

  it('declares one constructor parameter per injected provider', () => {
    // Compilers that emit decorator metadata write `[Object]` for the constructor's rest parameter
    expect(Reflect.getMetadata('design:paramtypes', createApiKeyGuard({ find: () => null }))).toEqual([]);
    expect(Reflect.getMetadata('design:paramtypes', context.Guard)).toHaveLength(1);
  });
});
