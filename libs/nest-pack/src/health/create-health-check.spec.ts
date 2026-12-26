import { Injectable, Logger, Module, type Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { bootstrapService } from '../bootstrap/bootstrap-service';
import { createHealthCheck } from './create-health-check';

/** What the checks ask; a test swaps the answers */
@Injectable()
class Dependencies {
  database: () => unknown = () => Promise.resolve([{ one: 1 }]);
  cache: () => unknown = () => 'PONG';
}

const checksOf = (dependencies: Dependencies) => ({ database: () => dependencies.database(), cache: () => dependencies.cache() });

describe('createHealthCheck', () => {
  let app: NestExpressApplication | undefined;
  let dependencies: Dependencies;
  let get: (path?: string) => Promise<{ status: number; body: unknown }>;
  const start = async (HealthCheck: Type) => {
    @Module({ providers: [Dependencies, HealthCheck] })
    class AppModule {}

    app = await bootstrapService(AppModule, {
      title: 'Test',
      description: 'Test',
      defaultPort: 0,
      env: { PORT: '0' },
      application: { logger: false },
      handlers: [HealthCheck],
    });
    dependencies = app.get(Dependencies);

    const base = (await app.getUrl()).replace('[::1]', 'localhost');
    get = async (path = '/health') => fetch(`${base}${path}`).then(async response => ({ status: response.status, body: await response.json() }));
  };

  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.close();
    app = undefined;
  });

  it('answers 200 while every check passes, in place of the service\'s own /health', async () => {
    await start(createHealthCheck({ inject: [Dependencies], checks: checksOf }));

    expect(await get()).toEqual({ status: 200, body: { status: 'ok', failing: [] } });
  });

  it('answers 503 with every failing check, whether it rejects or throws, and never why', async () => {
    await start(createHealthCheck({ inject: [Dependencies], checks: checksOf }));
    dependencies.database = () => Promise.reject(new Error('password authentication failed'));
    dependencies.cache = () => {
      throw new Error('connect ECONNREFUSED');
    };

    expect(await get()).toEqual({ status: 503, body: { status: 'error', failing: ['database', 'cache'] } });
  });

  it('answers 200 degraded while only optional checks fail', async () => {
    await start(createHealthCheck({ inject: [Dependencies], checks: checksOf, optional: ['cache'] }));
    dependencies.cache = () => Promise.reject(new Error('gone'));

    expect(await get()).toEqual({ status: 200, body: { status: 'degraded', failing: ['cache'] } });

    dependencies.database = () => Promise.reject(new Error('gone'));

    expect(await get()).toEqual({ status: 503, body: { status: 'error', failing: ['database', 'cache'] } });
  });

  it('counts a check that takes too long as failing', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await start(createHealthCheck({ inject: [Dependencies], checks: checksOf, timeout: 20 }));
    dependencies.database = () => new Promise(() => undefined);

    expect(await get()).toEqual({ status: 503, body: { status: 'error', failing: ['database'] } });
    expect(error).toHaveBeenCalledWith('database failed: no answer within 20 ms');
  });

  it('logs why a check fails once, and once when it recovers', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await start(createHealthCheck({ inject: [Dependencies], checks: checksOf }));

    const recovered = () => log.mock.calls.filter(([message]) => String(message).endsWith('recovered'));

    await get();
    expect(error).not.toHaveBeenCalled();
    expect(recovered()).toEqual([]);

    dependencies.database = () => Promise.reject(new Error('connect ECONNREFUSED'));
    await get();
    await get();
    expect(error.mock.calls).toEqual([['database failed: connect ECONNREFUSED']]);

    dependencies.database = () => Promise.resolve();
    await get();
    await get();
    expect(recovered()).toEqual([['database recovered']]);

    dependencies.database = () => Promise.reject(new Error('timeout'));
    await get();
    expect(error).toHaveBeenLastCalledWith('database failed: timeout');
  });

  it('answers its own path only, also without checks', async () => {
    await start(createHealthCheck({ checks: () => ({}), path: '/ready' }));

    expect(await get('/ready')).toEqual({ status: 200, body: { status: 'ok', failing: [] } });
    expect(await get('/health')).toEqual({ status: 200, body: { status: 'ok' } });
    expect(await get('/ready/more')).toMatchObject({ status: 404 });
  });

  it('only takes names of its checks as optional', () => {
    // @ts-expect-error there is no such check
    createHealthCheck({ checks: () => ({ database: () => 1 }), optional: ['cache'] });
  });
});
