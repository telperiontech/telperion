import { Controller, type ExecutionContext, Get, type INestApplication, Module, Req } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';

import { createJwtAuthGuard } from './create-jwt-auth-guard';

interface TokenPayload {
  sub: string;
  name: string;
}

const SECRET = 'test-secret-for-the-jwt-auth-guard-spec';
const AuthGuard = createJwtAuthGuard<TokenPayload>();
/** A second guard reading the token from a header of its own, with other messages and property */
const ApiKeyGuard = createJwtAuthGuard<TokenPayload, { headers: Record<string, string | undefined> }>({
  extract: request => request.headers['x-token'],
  expiredMessage: 'Expired',
  unauthorizedMessage: 'Denied',
  property: 'caller',
  verifyOptions: { audience: 'api' },
});

@Controller('me')
class MeController {
  @Get()
  me(@AuthGuard.user() user: TokenPayload) {
    return { name: user.name };
  }

  @Get('request')
  fromRequest(@Req() request: { user?: TokenPayload }) {
    return { sub: request.user?.sub, viaUserOf: AuthGuard.userOf(request)?.sub };
  }

  @Get('health')
  @AuthGuard.public()
  health(@AuthGuard.user() user: TokenPayload | undefined) {
    return { ok: true, user: user ?? null };
  }
}

@Controller('public')
@AuthGuard.public()
class PublicController {
  @Get()
  open() {
    return { ok: true };
  }
}

@Controller('api')
class ApiController {
  @Get()
  caller(@ApiKeyGuard.user() caller: TokenPayload, @Req() request: { caller?: TokenPayload }) {
    return { sub: caller.sub, onRequest: request.caller?.sub };
  }
}

@Module({
  imports: [JwtModule.register({ secret: SECRET })],
  controllers: [MeController, PublicController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
class AppModule {}

@Module({
  imports: [JwtModule.register({ secret: SECRET })],
  controllers: [ApiController],
  providers: [{ provide: APP_GUARD, useClass: ApiKeyGuard }],
})
class ApiModule {}

/** Starts the module's app and returns a request helper */
async function start(module: unknown) {
  const testing = await Test.createTestingModule({ imports: [module as typeof AppModule] }).compile();
  const app: INestApplication = testing.createNestApplication({ logger: false });

  await app.listen(0, '127.0.0.1');

  const base = await app.getUrl();
  const call = (path: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { headers }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));

  return { app, call, jwt: app.get(JwtService) };
}

describe('createJwtAuthGuard', () => {
  describe('with the defaults', () => {
    let context: Awaited<ReturnType<typeof start>>;
    let token: string;

    beforeAll(async () => {
      context = await start(AppModule);
      token = context.jwt.sign({ sub: 'ada', name: 'Ada' });
    });

    afterAll(() => context.app.close());

    const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

    it('hands the payload of a valid Bearer token to the handler', async () => {
      expect(await context.call('/me', bearer(token))).toEqual({ status: 200, body: { name: 'Ada' } });
    });

    it('writes the payload to request.user, also readable with userOf', async () => {
      expect(await context.call('/me/request', bearer(token))).toEqual({ status: 200, body: { sub: 'ada', viaUserOf: 'ada' } });
    });

    it('accepts the scheme in any case', async () => {
      expect(await context.call('/me', { authorization: `bearer ${token}` })).toMatchObject({ status: 200 });
    });

    it('answers 401 without a token, with another scheme or with a malformed header', async () => {
      for (const headers of [{}, { authorization: `Basic ${token}` }, { authorization: 'Bearer' }, { authorization: `Bearer ${token} extra` }]) {
        expect(await context.call('/me', headers)).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
      }
    });

    it('answers 401 for a token with a bad signature', async () => {
      const forged = new JwtService({ secret: 'another-secret' }).sign({ sub: 'eve', name: 'Eve' });

      expect(await context.call('/me', bearer(forged))).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
      expect(await context.call('/me', bearer('not.a.jwt'))).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
    });

    it('answers 401 TokenExpired for an expired token', async () => {
      const expired = context.jwt.sign({ sub: 'ada', name: 'Ada', exp: Math.floor(Date.now() / 1000) - 10 });

      expect(await context.call('/me', bearer(expired))).toMatchObject({ status: 401, body: { message: 'TokenExpired' } });
    });

    it('lets public routes and controllers through without a token, with no user', async () => {
      expect(await context.call('/me/health')).toEqual({ status: 200, body: { ok: true, user: null } });
      expect(await context.call('/public')).toEqual({ status: 200, body: { ok: true } });
    });

    it('does not verify tokens on public routes', async () => {
      expect(await context.call('/me/health', bearer('not.a.jwt'))).toEqual({ status: 200, body: { ok: true, user: null } });
    });
  });

  describe('isPublic', () => {
    /** The context of a controller method, as guards and interceptors get it */
    const contextOf = (controller: abstract new (...args: never[]) => object, method: string) =>
      ({ getHandler: () => (controller.prototype as Record<string, unknown>)[method], getClass: () => controller }) as unknown as ExecutionContext;

    it('tells public routes and controllers from the others', () => {
      expect(AuthGuard.isPublic(contextOf(MeController, 'health'))).toBe(true);
      expect(AuthGuard.isPublic(contextOf(PublicController, 'open'))).toBe(true);
      expect(AuthGuard.isPublic(contextOf(MeController, 'me'))).toBe(false);
    });

    it('reads only the markers of its own guard', () => {
      expect(ApiKeyGuard.isPublic(contextOf(MeController, 'health'))).toBe(false);
      expect(ApiKeyGuard.isPublic(contextOf(PublicController, 'open'))).toBe(false);
    });

    it('reads with the given reflector, the method before the controller', () => {
      const reflector = new Reflector();
      const read = vi.spyOn(reflector, 'getAllAndOverride');
      const context = contextOf(PublicController, 'open');

      expect(AuthGuard.isPublic(context, reflector)).toBe(true);
      expect(read).toHaveBeenCalledWith(expect.anything(), [context.getHandler(), PublicController]);
    });
  });

  describe('with options', () => {
    let context: Awaited<ReturnType<typeof start>>;

    beforeAll(async () => {
      context = await start(ApiModule);
    });

    afterAll(() => context.app.close());

    it('reads the token with extract, verifies with verifyOptions and writes to property', async () => {
      const token = context.jwt.sign({ sub: 'svc', name: 'Service' }, { audience: 'api' });

      expect(await context.call('/api', { 'x-token': token })).toEqual({ status: 200, body: { sub: 'svc', onRequest: 'svc' } });
      expect(await context.call('/api', { authorization: `Bearer ${token}` })).toMatchObject({ status: 401, body: { message: 'Denied' } });
    });

    it('rejects tokens that fail verifyOptions', async () => {
      const token = context.jwt.sign({ sub: 'svc', name: 'Service' }, { audience: 'web' });

      expect(await context.call('/api', { 'x-token': token })).toMatchObject({ status: 401, body: { message: 'Denied' } });
    });

    it('answers with its own expired message', async () => {
      const token = context.jwt.sign({ sub: 'svc', name: 'Service', aud: 'api', exp: Math.floor(Date.now() / 1000) - 10 });

      expect(await context.call('/api', { 'x-token': token })).toMatchObject({ status: 401, body: { message: 'Expired' } });
    });
  });
});
