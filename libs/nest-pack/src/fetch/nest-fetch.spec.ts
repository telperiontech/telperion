import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  Param,
  Post,
  Query,
  Redirect,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { createJwtAuthGuard } from '../auth/create-jwt-auth-guard';
import type { JwtAuthGuardVerifier } from '../auth/jwt-auth-guard-options';
import type { FetchReply } from './fetch-reply';
import type { FetchRequest } from './fetch-request';
import { NestFetch } from './nest-fetch';
import type { NestFetchApp } from './nest-fetch-options';

interface User {
  sub: string;
}

const VERIFIER = 'VERIFIER';
const AuthGuard = createJwtAuthGuard<User>({ verifier: VERIFIER });
/** `good` is valid, `old` expired (as jose's errors say), anything else invalid */
const verifier: JwtAuthGuardVerifier<User> = {
  verify: token =>
    ({
      good: () => Promise.resolve({ sub: 'ada' }),
      old: () => Promise.reject(Object.assign(new Error('expired'), { code: 'ERR_JWT_EXPIRED' })),
    })[token]?.() ?? Promise.reject(new Error('invalid')),
};

@Controller('items')
@AuthGuard.public()
class ItemsController {
  @Get()
  list() {
    return 'plain text';
  }

  @Get('old/:id')
  @Redirect('/items/new', 301)
  moved() {
    return undefined;
  }

  @Get('fail')
  fail(): never {
    throw new Error('Something broke');
  }

  @Get('files/*path')
  file(@Param('path') path: string[]) {
    return { path };
  }

  @Get(':id')
  one(@Param('id') id: string, @Query() query: unknown) {
    return { id, query };
  }

  @Post()
  create(@Body() body: unknown) {
    return { body };
  }

  @Delete(':id')
  @HttpCode(204)
  remove() {
    return { ignored: true };
  }
}

@Controller('me')
class MeController {
  @Get()
  me(@AuthGuard.user() user: User) {
    return user;
  }
}

@Module({
  controllers: [ItemsController, MeController],
  providers: [{ provide: VERIFIER, useValue: verifier }, { provide: APP_GUARD, useClass: AuthGuard }],
})
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply((_request: FetchRequest, reply: FetchReply, next: () => void) => (reply.headers.set('x-middleware', 'items'), next()))
      .forRoutes('items');
  }
}

const origin = 'https://app.example.com';
/** The status, a header and the body text of an answer */
const answer = (response: Response, header = 'content-type') =>
  response.text().then(text => ({ status: response.status, header: response.headers.get(header), text }));

describe('NestFetch', () => {
  let nest: NestFetchApp;

  beforeAll(async () => {
    nest = await NestFetch.create(AppModule, { logger: false });
  });

  afterAll(() => nest.app.close());

  const get = (path: string, init?: RequestInit) => nest.handle(new Request(`${origin}${path}`, init));

  it('routes with parameters and a query string; a repeated name gives an array', async () => {
    const response = await get('/items/42?full=1&tag=a&tag=b');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({ id: '42', query: { full: '1', tag: ['a', 'b'] } });
  });

  it('gives a wildcard parameter as segments', async () => {
    expect(await (await get('/items/files/a/b.txt')).json()).toEqual({ path: ['a', 'b.txt'] });
  });

  it('answers text as text', async () => {
    expect(await answer(await get('/items'))).toEqual({ status: 200, header: 'text/plain;charset=UTF-8', text: 'plain text' });
  });

  it('parses JSON and URL-encoded bodies', async () => {
    const json = await get('/items', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"Ada"}' });
    const form = await get('/items', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=Ada' });

    expect([json.status, await json.json()]).toEqual([201, { body: { name: 'Ada' } }]);
    expect(await form.json()).toEqual({ body: { name: 'Ada' } });
  });

  it('drops the body of a status without one', async () => {
    expect(await answer(await get('/items/42', { method: 'DELETE' }))).toEqual({ status: 204, header: null, text: '' });
  });

  it('redirects', async () => {
    expect(await answer(await get('/items/old/7'), 'location')).toEqual({ status: 301, header: '/items/new', text: '' });
  });

  it('runs GET routes for HEAD requests', async () => {
    expect((await get('/items/42', { method: 'HEAD' })).status).toBe(200);
  });

  it('runs middleware on its routes only', async () => {
    expect((await get('/items/42')).headers.get('x-middleware')).toBe('items');
    expect((await get('/me')).headers.get('x-middleware')).toBeNull();
  });

  it("answers unknown routes with Nest's 404", async () => {
    expect(await (await get('/nothing')).json()).toEqual({ message: 'Cannot GET /nothing', error: 'Not Found', statusCode: 404 });
  });

  it("answers errors with Nest's 500", async () => {
    expect(await answer(await get('/items/fail'))).toMatchObject({ status: 500, text: '{"statusCode":500,"message":"Internal server error"}' });
  });

  it('runs guards unchanged: no token, a valid one, an expired one', async () => {
    const as = (token?: string) => get('/me', { headers: token ? { authorization: `Bearer ${token}` } : {} }).then(answer);

    expect(await as()).toMatchObject({ status: 401, text: expect.stringContaining('"message":"Unauthorized"') });
    expect(await as('good')).toMatchObject({ status: 200, text: '{"sub":"ada"}' });
    expect(await as('old')).toMatchObject({ status: 401, text: expect.stringContaining('"message":"TokenExpired"') });
  });
});

describe('NestFetch with a global prefix', () => {
  it('serves the routes under the prefix only', async () => {
    const { app, handle } = await NestFetch.create(AppModule, { logger: false, globalPrefix: '/lab/api' });
    const statuses = await Promise.all(['/lab/api/items/1', '/items/1'].map(path => handle(new Request(`${origin}${path}`)).then(({ status }) => status)));

    expect(statuses).toEqual([200, 404]);

    await app.close();
  });
});
