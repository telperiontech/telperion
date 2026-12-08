import { Controller, Get, type INestApplication, Module, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';

import { createClaimBoundVerifier } from './create-claim-bound-verifier';
import { createJwtAuthGuard } from './create-jwt-auth-guard';
import type { JwtAuthGuardVerifier } from './jwt-auth-guard-options';

interface TokenPayload {
  sub: string;
  tenantId?: string;
}

interface TenantRequest {
  headers: Record<string, string | string[] | undefined>;
}

const SECRET = 'test-secret-for-the-claim-bound-verifier-spec';
/** The tenant of a request: here simply a header, in apps usually what a middleware resolved from the host */
const tenantOf = (request: TenantRequest) => (request.headers['x-tenant'] as string | undefined) ?? null;
const TenantTokenVerifier = createClaimBoundVerifier<TokenPayload, TenantRequest>({
  claim: payload => payload.tenantId ?? null,
  expected: tenantOf,
});
const AuthGuard = createJwtAuthGuard<TokenPayload>({ verifier: TenantTokenVerifier });

@Controller('me')
class MeController {
  @Get()
  me(@AuthGuard.user() user: TokenPayload) {
    return { sub: user.sub };
  }
}

@Module({
  imports: [JwtModule.register({ secret: SECRET })],
  controllers: [MeController],
  providers: [TenantTokenVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
class AppModule {}

describe('createClaimBoundVerifier', () => {
  describe('with the JwtService behind a createJwtAuthGuard', () => {
    let app: INestApplication;
    let jwt: JwtService;
    let call: (token: string, tenant?: string) => Promise<{ status: number; body: unknown }>;

    beforeAll(async () => {
      const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
      app = testing.createNestApplication({ logger: false });
      await app.listen(0, '127.0.0.1');

      const base = await app.getUrl();
      jwt = app.get(JwtService);
      call = (token, tenant) =>
        fetch(`${base}/me`, { headers: { authorization: `Bearer ${token}`, ...(tenant ? { 'x-tenant': tenant } : {}) } }).then(async response => ({
          status: response.status,
          body: (await response.json()) as unknown,
        }));
    });

    afterAll(() => app.close());

    it('accepts a token whose claim matches the request', async () => {
      expect(await call(jwt.sign({ sub: 'ada', tenantId: 'acme' }), 'acme')).toEqual({ status: 200, body: { sub: 'ada' } });
      expect(await call(jwt.sign({ sub: 'root' }))).toEqual({ status: 200, body: { sub: 'root' } });
    });

    it('answers 401 for a token bound to another value', async () => {
      expect(await call(jwt.sign({ sub: 'ada', tenantId: 'acme' }), 'globex')).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
      expect(await call(jwt.sign({ sub: 'ada', tenantId: 'acme' }))).toMatchObject({ status: 401 });
      expect(await call(jwt.sign({ sub: 'root' }), 'acme')).toMatchObject({ status: 401 });
    });

    it('answers 401 for a token that does not verify', async () => {
      expect(await call(jwt.sign({ sub: 'ada', tenantId: 'acme' }, { secret: 'another-secret' }), 'acme')).toMatchObject({ status: 401 });
    });
  });

  describe('with a verifier of its own', () => {
    const BASE = Symbol('base verifier');
    const base: JwtAuthGuardVerifier<TokenPayload, TenantRequest> = {
      verify: token => (token === 'good' ? { sub: 'ada', tenantId: 'acme' } : Promise.reject(new Error('bad token'))),
    };
    const Verifier = createClaimBoundVerifier<TokenPayload, TenantRequest>({
      claim: payload => payload.tenantId,
      expected: tenantOf,
      verifier: BASE,
      message: 'Wrong tenant',
    });
    let verifier: JwtAuthGuardVerifier<TokenPayload, TenantRequest>;

    beforeAll(async () => {
      const testing = await Test.createTestingModule({ providers: [{ provide: BASE, useValue: base }, Verifier] }).compile();
      verifier = testing.get(Verifier);
    });

    it('passes the payload of the base verifier when the claim matches', async () => {
      expect(await verifier.verify('good', { headers: { 'x-tenant': 'acme' } })).toEqual({ sub: 'ada', tenantId: 'acme' });
    });

    it('refuses with its message when the claim does not match', async () => {
      await expect(verifier.verify('good', { headers: { 'x-tenant': 'globex' } })).rejects.toEqual(new UnauthorizedException('Wrong tenant'));
    });

    it('passes the error of the base verifier on', async () => {
      await expect(verifier.verify('bad', { headers: { 'x-tenant': 'acme' } })).rejects.toThrow('bad token');
    });
  });

  it('throws when verifyOptions come with a verifier', () => {
    expect(() => createClaimBoundVerifier({ claim: () => null, expected: () => null, verifier: 'x', verifyOptions: { audience: 'api' } })).toThrow(/verifyOptions/);
  });
});
