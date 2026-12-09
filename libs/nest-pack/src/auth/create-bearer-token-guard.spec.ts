import { Controller, Get, type INestApplication, Module, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import type { BearerTokenGuardOptions } from './bearer-token-guard-options';
import { createBearerTokenGuard } from './create-bearer-token-guard';

const CONFIG = 'CONFIG';

/** Starts an app with a `/metrics` route behind a guard of the given options and config */
async function start(options: Partial<BearerTokenGuardOptions<[Record<string, string | undefined>]>>, config: Record<string, string | undefined>) {
  const Guard = createBearerTokenGuard<[Record<string, string | undefined>]>({ inject: [CONFIG], token: (values) => values['METRICS_TOKEN'], ...options });

  @Controller('metrics')
  @UseGuards(Guard)
  class MetricsController {
    @Get()
    metrics() {
      return { ok: true };
    }
  }

  @Module({ controllers: [MetricsController], providers: [{ provide: CONFIG, useValue: config }] })
  class AppModule {}

  const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = testing.createNestApplication({ logger: false });

  await app.listen(0, '127.0.0.1');

  const base = await app.getUrl();
  const call = (headers: Record<string, string> = {}) =>
    fetch(`${base}/metrics`, { headers }).then(async (response) => ({ status: response.status, body: (await response.json()) as unknown }));

  return { app, call };
}

describe('createBearerTokenGuard', () => {
  describe('with a token configured', () => {
    let context: Awaited<ReturnType<typeof start>>;

    beforeAll(async () => (context = await start({}, { METRICS_TOKEN: 's3cr3t' })));
    afterAll(() => context.app.close());

    it('lets the right token through, with the scheme in any case', async () => {
      expect(await context.call({ authorization: 'Bearer s3cr3t' })).toEqual({ status: 200, body: { ok: true } });
      expect(await context.call({ authorization: 'bearer s3cr3t' })).toMatchObject({ status: 200 });
    });

    it('answers 401 without a token, with a wrong one or another scheme', async () => {
      for (const headers of [{}, { authorization: 'Bearer s3cr3' }, { authorization: 'Bearer s3cr3t!' }, { authorization: 'Basic s3cr3t' }, { authorization: 'Bearer' }]) {
        expect(await context.call(headers)).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
      }
    });
  });

  describe('without a token configured', () => {
    it.each([undefined, ''])('answers 404 for %j by default, even with a token', async (token) => {
      const context = await start({}, { METRICS_TOKEN: token });

      expect(await context.call({ authorization: 'Bearer anything' })).toMatchObject({ status: 404 });
      await context.app.close();
    });

    it('answers 401 with whenUnset: unauthorized and its message', async () => {
      const context = await start({ whenUnset: 'unauthorized', unauthorizedMessage: 'Denied' }, {});

      expect(await context.call({ authorization: 'Bearer anything' })).toMatchObject({ status: 401, body: { message: 'Denied' } });
      await context.app.close();
    });
  });

  it('declares one constructor parameter per injected provider', () => {
    // Compilers that emit decorator metadata write `[Object]` for the constructor's rest parameter
    expect(Reflect.getMetadata('design:paramtypes', createBearerTokenGuard({ token: () => 'fixed' }))).toEqual([]);
    expect(Reflect.getMetadata('design:paramtypes', createBearerTokenGuard({ inject: [CONFIG], token: () => 'fixed' }))).toHaveLength(1);
  });

  it('works without injected providers', async () => {
    const context = await start({ inject: [], token: () => 'fixed' }, {});

    expect(await context.call({ authorization: 'Bearer fixed' })).toMatchObject({ status: 200 });
    await context.app.close();
  });
});
