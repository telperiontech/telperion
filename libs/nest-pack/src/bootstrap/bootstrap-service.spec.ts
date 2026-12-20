import { createHmac } from 'node:crypto';

import { Body, Controller, Get, Injectable, Module, type NestMiddleware, Post, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { IsInt, IsString } from 'class-validator';
import type { NextFunction, Request, Response } from 'express';

import { bootstrapService } from './bootstrap-service';

class CreateItem {
  @IsString()
  name!: string;

  @Type(() => Number)
  @IsInt()
  count!: number;
}

@Controller('items')
class ItemsController {
  @Get()
  list() {
    return ['a'];
  }

  @Post()
  create(@Body() item: CreateItem) {
    return { item, isInstance: item instanceof CreateItem };
  }

  @Get('cookie')
  cookie(@Req() request: Request) {
    return { signed: request.signedCookies as unknown, ip: request.ip };
  }
}

// esbuild (vitest) emits no decorator metadata: give the pipe the body's type as tsc would
Reflect.defineMetadata('design:paramtypes', [CreateItem], ItemsController.prototype, 'create');

/** A middleware provider: records the requests it sees and whether their body was parsed yet */
@Injectable()
class SeenMiddleware implements NestMiddleware {
  readonly seen: { path: string; parsed: boolean }[] = [];

  use(request: Request, _response: Response, next: NextFunction): void {
    this.seen.push({ path: request.path, parsed: request.body !== undefined });
    next();
  }
}

@Module({ controllers: [ItemsController], providers: [SeenMiddleware] })
class AppModule {}

/** A cookie value signed as `cookie-parser` checks it */
const signed = (value: string, secret: string) => `s:${value}.${createHmac('sha256', secret).update(value).digest('base64').replace(/=+$/, '')}`;

describe('bootstrapService', () => {
  let app: NestExpressApplication | undefined;
  const start = async (options: Partial<Parameters<typeof bootstrapService>[1]> = {}) => {
    app = await bootstrapService(AppModule, {
      title: 'Test service',
      description: 'A service of the tests',
      defaultPort: 0,
      env: { PORT: '0', COOKIE_SECRET: 'secret', CORS_ORIGINS: ' https://app.example.com, ,https://admin.example.com ' },
      application: { logger: false },
      ...options,
    });

    return (await app.getUrl()).replace('[::1]', 'localhost');
  };

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('answers /health, the routes and the API document', async () => {
    const base = await start();

    expect(await (await fetch(`${base}/health`)).json()).toEqual({ status: 'ok' });
    expect(await (await fetch(`${base}/items`)).json()).toEqual(['a']);

    const document = (await (await fetch(`${base}/docs-json`)).json()) as { info: Record<string, string>; paths: object; components: object };
    expect(document.info).toMatchObject({ title: 'Test service', description: 'A service of the tests', version: '1.0' });
    expect(Object.keys(document.paths)).toEqual(expect.arrayContaining(['/items', '/items/cookie']));
    expect(document.components).toMatchObject({ securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } });
    expect((await fetch(`${base}/docs`)).status).toBe(200);
  });

  it('validates and transforms bodies, and strips unknown properties', async () => {
    const base = await start();
    const post = (body: object) => fetch(`${base}/items`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    expect(await (await post({ name: 'x', count: '3', extra: true })).json()).toEqual({ item: { name: 'x', count: 3 }, isInstance: true });
    expect((await post({ name: 1, count: 'x' })).status).toBe(400);
  });

  it('sets the helmet headers without a Content-Security-Policy', async () => {
    const response = await fetch(`${await start()}/items`);

    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBeNull();
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('allows the CORS_ORIGINS with credentials, and no other origin', async () => {
    const base = await start();
    const from = (origin: string) => fetch(`${base}/items`, { headers: { Origin: origin } });
    const allowed = await from('https://admin.example.com');
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://admin.example.com');
    expect(allowed.headers.get('access-control-allow-credentials')).toBe('true');
    expect((await from('https://evil.example.org')).headers.get('access-control-allow-origin')).toBeNull();
  });

  it('takes the cors given in place of the default, also as a delegate per request', async () => {
    const base = await start({
      cors: (request: Request, callback: (error: Error | null, options: object) => void) =>
        callback(null, request.path.startsWith('/items/cookie') ? { origin: true, credentials: false } : { origin: ['https://app.example.com'], credentials: true }),
    });
    const preflight = (path: string, origin: string) =>
      fetch(`${base}${path}`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
    const open = await preflight('/items/cookie', 'https://shop.example.org');
    expect(open.headers.get('access-control-allow-origin')).toBe('https://shop.example.org');
    expect(open.headers.get('access-control-allow-credentials')).toBeNull();
    expect((await preflight('/items', 'https://shop.example.org')).headers.get('access-control-allow-origin')).toBeNull();
    // The delegate replaces the default: CORS_ORIGINS no longer apply.
    expect((await preflight('/items', 'https://admin.example.com')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await preflight('/items', 'https://app.example.com')).headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('exposes no answer headers by default, and the exposedHeaders when given', async () => {
    const exposed = async (options: Partial<Parameters<typeof bootstrapService>[1]>) =>
      (await fetch(`${await start(options)}/items`, { headers: { Origin: 'https://app.example.com' } })).headers.get('access-control-expose-headers');

    expect(await exposed({})).toBeNull();
    await app?.close();
    expect(await exposed({ exposedHeaders: ['ETag', 'Idempotent-Replayed'] })).toBe('ETag,Idempotent-Replayed');
  });

  it('keeps idle connections open for 120 s, and headers 1 s longer, by default', async () => {
    await start();

    expect(app?.getHttpServer()).toMatchObject({ keepAliveTimeout: 120_000, headersTimeout: 121_000 });
  });

  it('takes the keepAliveTimeout and headersTimeout given', async () => {
    await start({ keepAliveTimeout: 65_000 });
    expect(app?.getHttpServer()).toMatchObject({ keepAliveTimeout: 65_000, headersTimeout: 66_000 });
    await app?.close();

    await start({ keepAliveTimeout: 65_000, headersTimeout: 90_000 });
    expect(app?.getHttpServer()).toMatchObject({ keepAliveTimeout: 65_000, headersTimeout: 90_000 });
  });

  it('reads signed cookies with COOKIE_SECRET and trusts the first proxy', async () => {
    const base = await start();
    const response = await fetch(`${base}/items/cookie`, {
      headers: { Cookie: `session=${encodeURIComponent(signed('abc', 'secret'))}; forged=${encodeURIComponent(signed('abc', 'other'))}`, 'X-Forwarded-For': '203.0.113.7' },
    });

    expect(await response.json()).toEqual({ signed: { session: 'abc', forged: false }, ip: '203.0.113.7' });
  });

  it('serves the routes under /v<apiVersion>, with /health and the document unversioned', async () => {
    const base = await start({ apiVersion: '1', docsPath: 'api-docs', documentVersion: '2.3', env: { PORT: '0', TRUST_PROXY: 'false' } });

    expect(await (await fetch(`${base}/v1/items`)).json()).toEqual(['a']);
    expect((await fetch(`${base}/items`)).status).toBe(404);
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect(await (await fetch(`${base}/api-docs-json`)).json()).toMatchObject({ info: { version: '2.3' } });
    expect(app?.getHttpAdapter().getInstance<{ get(name: string): unknown }>().get('trust proxy')).toBe(false);
  });

  it('runs the handlers before the routes, with the helmet and validation options given', async () => {
    const seen: string[] = [];
    const base = await start({
      handlers: [(request: Request, _response: Response, next: NextFunction) => (seen.push(request.path), next())],
      helmet: { xContentTypeOptions: false },
      validation: { whitelist: false },
    });
    const response = await fetch(`${base}/items`);
    expect(response.headers.get('x-content-type-options')).toBeNull();
    expect(seen).toEqual(['/items']);

    const posted = await fetch(`${base}/items`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x', count: 1, extra: true }) });
    expect(await posted.json()).toMatchObject({ item: { extra: true } });
  });

  it("runs a middleware class of handlers as the app's instance, before the body parsers", async () => {
    const base = await start({ handlers: [SeenMiddleware] });

    await fetch(`${base}/items`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x', count: 1 }) });
    expect(app?.get(SeenMiddleware).seen).toEqual([{ path: '/items', parsed: false }]);
  });

  it('reads comma-separated origins', () => {
    expect(bootstrapService.corsOrigins(' https://a.example.com,,https://b.example.com ')).toEqual(['https://a.example.com', 'https://b.example.com']);
    expect(bootstrapService.corsOrigins(undefined)).toEqual([]);
  });
});
