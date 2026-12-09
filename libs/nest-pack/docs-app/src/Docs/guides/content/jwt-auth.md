## A guard on every route

Creates a guard that requires a valid JWT on every route, for use as the global `APP_GUARD`. Tokens are verified with the `JwtService` of `@nestjs/jwt`, so register `JwtModule` in the app, or with a verifier of your own (see [Verifying with your own verifier](#verifying-with-your-own-verifier)).

```typescript
import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

export const AuthGuard = createJwtAuthGuard<TokenPayload>();

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET })],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}

@Controller('huddles')
export class HuddlesController {
  @Get()
  list(@AuthGuard.user() user: TokenPayload) {}

  @Get('health')
  @AuthGuard.public() // no token needed; also works on a controller
  health() {}
}
```

| Request | Answer |
| --- | --- |
| route or controller with `@AuthGuard.public()` | passes, without verifying any token (see [`publicRoutes`](#optional-users-on-public-routes)) |
| no token, another scheme, invalid signature or claims | **401** `unauthorizedMessage` (`'Unauthorized'`) |
| expired token (see `isExpired`) | **401** `expiredMessage` (`'TokenExpired'`), so clients can renew the token and retry |
| valid token | passes; the payload is on `request.user`, `@AuthGuard.user()` and `AuthGuard.userOf(request)` |

Markers are per guard: `AuthGuard.isPublic()` reads only the `public()` markers of `AuthGuard`.

**Options** (all optional):

- `extract(request)` — reads the token; default: `Authorization: Bearer <token>` (scheme case-insensitive)
- `verifyOptions` — options of `JwtService.verifyAsync`, e.g. `audience`, `issuer`; only without a `verifier`
- `verifier` — the injection token of a verifier of your own, in place of the `JwtService`
- `isExpired(error)` — whether a verification error means an expired token; default: jsonwebtoken's (`error.name === 'TokenExpiredError'`) and jose's (`error.code === 'ERR_JWT_EXPIRED'`) errors
- `publicRoutes` — `'skip'` (default) or `'optional'`, see below
- `expiredMessage`, `unauthorizedMessage` — messages of the 401 answers
- `property` — the request property the payload is written to (default `'user'`, where Passport and most code expect it)

**Public routes in other guards and interceptors**: `AuthGuard.isPublic(context)` tells whether the route is marked with `@AuthGuard.public()` (a method's setting replaces its controller's), so throttling, auditing or user-resolving code can skip public routes without knowing the metadata key. Pass the injected `Reflector` as the second argument, or leave it out to use one of the guard's own.

```typescript
@Injectable()
export class CurrentUserInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    return AuthGuard.isPublic(context) ? next.handle() : this.users.resolve(context).pipe(switchMap(() => next.handle()));
  }
}
```

With [`@telperion/ng-pack/http`](/ng-pack/guides/api), detect the expired answer in `ApiAuth.expired`: `error => error.status === 401 && error.error?.message === 'TokenExpired'`.

## Verifying with your own verifier

Services that verify tokens otherwise, e.g. against a JWKS with [jose](https://github.com/panva/jose), provide an object with `verify(token, request)` and pass its injection token as `verifier`. `verify` returns the payload (or a promise of it) and throws or rejects for invalid tokens. With a `verifier` the guard never asks for the `JwtService`, so `@nestjs/jwt` need not be installed.

```typescript
import { createJwtAuthGuard, type JwtAuthGuardVerifier } from '@telperion/nest-pack/auth';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS_VERIFIER = Symbol('jwks-verifier');
const jwks = createRemoteJWKSet(new URL('https://auth.example.com/.well-known/jwks.json'));

export const AuthGuard = createJwtAuthGuard<TokenPayload>({ verifier: JWKS_VERIFIER });

@Module({
  providers: [
    {
      provide: JWKS_VERIFIER,
      useValue: {
        verify: token => jwtVerify<TokenPayload>(token, jwks, { issuer: 'https://auth.example.com' }).then(({ payload }) => payload),
      } satisfies JwtAuthGuardVerifier<TokenPayload>,
    },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
```

`verifyOptions` are options of the `JwtService` only: give the verifier its own options instead. Passing both is a type error, and `createJwtAuthGuard` throws at runtime. jose's expired error (`ERR_JWT_EXPIRED`) answers `expiredMessage` like jsonwebtoken's `TokenExpiredError`; for other libraries pass `isExpired`.

Without a `verifier`, the guard resolves the `JwtService` through `ModuleRef` across the whole app at the first request, so `@nestjs/jwt` is loaded only then. With several `JwtModule` registrations, Nest's lookup returns the last registered one; to pin one, pass a `verifier` that wraps it (`{ verify: token => jwt.verifyAsync(token) }`).

## Optional users on public routes

With `publicRoutes: 'optional'`, public routes still read the token, so the handler knows the caller when there is one:

```typescript
export const AuthGuard = createJwtAuthGuard<TokenPayload>({ publicRoutes: 'optional' });

@Controller('feed')
export class FeedController {
  @Get()
  @AuthGuard.public()
  feed(@AuthGuard.user() user: TokenPayload | undefined) {
    // user: the payload of a valid token, or undefined
  }
}
```

| Request on a public route | `'skip'` (default) | `'optional'` |
| --- | --- | --- |
| no token | passes, no user | passes, no user |
| valid token | passes, no user | passes; the payload is on `request.user`, `@AuthGuard.user()` and `userOf` |
| invalid or expired token | passes, no user | passes as anonymous (no 401) |

Routes without `public()` behave the same in both modes.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a real Nest app with the guard of this page, unchanged, started with [`NestFetch`](/nest-pack/fetch/nest-fetch) of `@telperion/nest-pack/fetch`: a verifier with jose, `publicRoutes: 'optional'`, the protected `huddles` and the public `feed`. The frame signs each token with a demo key, standing in for your identity provider, and sends the request; each row shows what Nest answered.

<!-- demo: jwt-auth -->
