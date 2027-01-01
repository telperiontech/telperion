# @telperion/nest-pack
NestJS utilities: auth and access guards, an OpenID sign-in flow, host resolution, rotating signing keys, service bootstrap, health checks and CLI commands, an offline license gate, private npm and container registries, single-page app serving, Nest on fetch runtimes, validation helpers and pagination

[![npm](https://img.shields.io/npm/v/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![npm](https://img.shields.io/npm/dm/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=nest-pack)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=nest-pack)
[![npm](https://img.shields.io/npm/l/@telperion/nest-pack.svg)](https://github.com/telperiontech/telperion/blob/main/LICENSE)

The NestJS counterpart of [`@telperion/ng-pack`](../ng-pack).

**Documentation:** [open-source.telperion.tr/nest-pack](https://open-source.telperion.tr/nest-pack)

## Installation
* npm: `npm install @telperion/nest-pack --save`
* yarn: `yarn add @telperion/nest-pack`
* pnpm: `pnpm i -S @telperion/nest-pack`

Requires `@nestjs/common` and `@nestjs/core` (11 or 12).

## Entry points

| Import path | Contents | Extra requirements |
| --- | --- | --- |
| `@telperion/nest-pack` | `createAccessGuard`, `createHostResolver` | |
| `@telperion/nest-pack/access` | `createAccessGuard` | |
| `@telperion/nest-pack/host` | `createHostResolver` | |
| `@telperion/nest-pack/auth` | `createJwtAuthGuard`, `createBearerTokenGuard`, `createSignInGuard`, `createApiKeyGuard`, `createClaimBoundVerifier` | `@nestjs/jwt` 11 or 12 (optional peer dependency) for `createJwtAuthGuard` and `createClaimBoundVerifier`, unless they have a `verifier` |
| `@telperion/nest-pack/sign-in` | `OidcSignIn`, `SignInCodes`, types `OidcSignInOptions`, `OidcSignInCookieOptions`, `OidcSignInReason`, `OidcSignInState`, `SignInCodesOptions`, `SignInCodeStore`, `StoredSignInCode`, `TakenSignInCode`, `RedeemSignInCode`, `SignInChallenge` | `express` and `cookie-parser` (optional peer dependencies, with `@nestjs/platform-express`), and `jose` 6 for `OidcRelyingParty` |
| `@telperion/nest-pack/refresh-tokens` | `RefreshRotation`, types `RefreshState`, `IssuedRefreshToken`, `RefreshVerdict`, `RefreshRotationOptions` | |
| `@telperion/nest-pack/webhooks` | `RawJsonBody`, types `RawJson`, `RawJsonBodyOptions` | |
| `@telperion/nest-pack/signing-keys` | `SigningKeys`, `SigningKeySchedule`, `SigningKeyRecord`, `SigningKeysModule`, `SigningKeysCommand` | `@nestjs/typeorm`, `typeorm`, `jose` 6, `rxjs` 7 and `pg` 8 (optional peer dependencies) |
| `@telperion/nest-pack/relay` | `PgRelayModule`, `PgRelayRunner`, types `PgRelayConsumer`, `PgRelayModuleOptions` | `@nestjs/typeorm`, `typeorm` and `rxjs` 7 (optional peer dependencies) |
| `@telperion/nest-pack/signing-keys/testing` | `TestSigningKeys` | as `signing-keys` |
| `@telperion/nest-pack/bootstrap` | `bootstrapService` | `@nestjs/platform-express`, `@nestjs/swagger`, `helmet` and `cookie-parser` (optional peer dependencies) |
| `@telperion/nest-pack/health` | `createHealthCheck`, types `HealthCheckOptions`, `HealthChecks`, `HealthReport`, `HealthStatus`, `HealthCheckType` | `rxjs` 7 and `express` (optional peer dependencies, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/spa` | `createSpaController`, `createNotFoundFilter` | `express` (optional peer dependency, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/npm-registry` | `createNpmRegistry`, `FilesystemArtifactStorage`, `NpmRegistryError`, `NpmVersionExistsError`, types `NpmPackageStore`, `NpmVersion`, `ArtifactStorage`, `NpmRegistryOptions`, `NpmRegistryConfigured`, `NpmUnauthorizedMessages`, `NpmRegistryMiddleware`, `NpmPrincipal`, `NpmClient`, `NpmDownload` | `express` (optional peer dependency, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/npm-registry/testing` | `MemoryNpmPackageStore`, `MemoryArtifactStorage` | as `npm-registry` |
| `@telperion/nest-pack/maven-registry` | `createMavenRegistry`, `FilesystemArtifactStorage`, `MavenRegistryError`, `MavenVersionExistsError`, types `MavenPackageStore`, `MavenVersion`, `MavenFile`, `StreamedArtifactStorage`, `ArtifactRange`, `MavenRegistryOptions`, `MavenRegistryConfigured`, `MavenUnauthorizedMessages`, `MavenRegistryMiddleware`, `MavenClient`, `MavenDownload` | `express` (optional peer dependency, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/maven-registry/testing` | `MemoryMavenPackageStore`, `MemoryArtifactStorage` | as `maven-registry` |
| `@telperion/nest-pack/swift-registry` | `createSwiftRegistry`, `FilesystemArtifactStorage`, `SwiftRegistryError`, `SwiftVersionExistsError`, types `SwiftPackageStore`, `SwiftVersion`, `SwiftManifest`, `SwiftSignature`, `StreamedArtifactStorage`, `ArtifactRange`, `SwiftRegistryOptions`, `SwiftRegistryConfigured`, `SwiftUnauthorizedMessages`, `SwiftRegistryMiddleware`, `SwiftClient`, `SwiftDownload` | `express` (optional peer dependency, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/swift-registry/testing` | `MemorySwiftPackageStore`, `MemoryArtifactStorage` | as `swift-registry` |
| `@telperion/nest-pack/docker-registry` | `createDockerRegistry`, `GhcrImageSource`, `DockerRegistryError`, `ImageSourceError`, types `ImageSource`, `SourceManifest`, `SourceBlob`, `DockerRegistryOptions`, `DockerRegistryConfigured`, `DockerUnauthorizedMessages`, `DockerRegistryType`, `DockerClient`, `DockerDownload` | `express` (optional peer dependency, with `@nestjs/platform-express`) |
| `@telperion/nest-pack/docker-registry/testing` | `MemoryImageSource` | as `docker-registry` |
| `@telperion/nest-pack/fetch` | `NestFetch`, `FetchHttpAdapter`, types `FetchRequest`, `FetchReply` | |
| `@telperion/nest-pack/fetch/node` | `FetchBundling`, and stand-ins for Node built-ins (`fetch/node/http`, `fetch/node/util`, …) | |
| `@telperion/nest-pack/cli` | `runServiceCli`, type `CliCommand` | |
| `@telperion/nest-pack/license` | `LicenseGate`, types `LicenseRequirement`, `LicenseVerdict`, `LicensedApp`, `LicenseLogger` | `rxjs` 7 (optional peer dependency) |
| `@telperion/nest-pack/validation` | `Trim`, `Nullable` | `class-transformer` and `class-validator` (optional peer dependencies) |
| `@telperion/nest-pack/pagination` | `PageQuery`, `Page` | `class-transformer` and `class-validator` (optional peer dependencies) |
| `@telperion/nest-pack/vite` | `nestService`, `restartOnBuild`, types `NestServiceOptions`, `RestartOnBuildOptions` | `vite` 6, 7 or 8 (optional peer dependency); usually with `unplugin-swc` |

The root entry point does not include `auth`, `sign-in`, `refresh-tokens`, `webhooks`, `signing-keys`, `relay`, `bootstrap`, `health`, `spa`, `npm-registry`, `maven-registry`, `swift-registry`, `docker-registry`, `fetch`, `cli`, `license`, `validation`, `pagination` or `vite`, so projects without `@nestjs/jwt`, TypeORM, jose, Swagger, helmet, Express, Vite, class-transformer or class-validator are not affected.

## Auth

### Create JWT Auth Guard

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

With `@telperion/ng-pack/http`, detect the expired answer in `ApiAuth.expired`: `error => error.status === 401 && error.error?.message === 'TokenExpired'`.

#### Verifying with your own verifier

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

#### Optional users on public routes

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

### Create Bearer Token Guard

Creates a guard that lets a request through when its `Authorization: Bearer <token>` header carries one fixed token, e.g. for a Prometheus `/metrics` endpoint or an internal webhook. The token is compared with `safeEqual` of [`@telperion/node-utils/crypto`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#safe-equal), in constant time and without revealing its length.

```typescript
import { createBearerTokenGuard } from '@telperion/nest-pack/auth';
import { CONTENT_TYPE, processFamilies } from '@telperion/node-utils/promtext';
import { ConfigService } from '@nestjs/config';

export const MetricsTokenGuard = createBearerTokenGuard({
  inject: [ConfigService],
  token: (config: ConfigService) => config.get<string>('METRICS_TOKEN'),
});

@Controller('metrics')
@UseGuards(MetricsTokenGuard)
export class MetricsController {
  @Get()
  @Header('Content-Type', CONTENT_TYPE)
  @Header('Cache-Control', 'no-store')
  metrics(): string {
    return processFamilies();
  }
}
```

| Request | Answer |
| --- | --- |
| `Authorization: Bearer <token>` (scheme in any case) | passes |
| no header, another scheme or a wrong token | **401** `unauthorizedMessage` (`'Unauthorized'`) |
| any, while the token is unset or empty | **404**, as if the route did not exist; **401** with `whenUnset: 'unauthorized'` |

| Option | Default | Description |
| --- | --- | --- |
| `token` | | Reads the token from the providers in `inject`, once when Nest creates the guard |
| `inject` | `[]` | Providers handed to `token`, e.g. `[ConfigService]` |
| `whenUnset` | `'not-found'` | `'not-found'` or `'unauthorized'` while no token is configured |
| `unauthorizedMessage` | `'Unauthorized'` | Message of the 401 answer |

### Create Sign-In Guard

`createSignInGuard` makes a guard for routes that need a recent sign-in of an allowed user, e.g. an admin panel's API on a cookie session. The app finds the sign-in its own way (`resolve`); the guard checks its age, asks `allows` about the principal, requires a header on writes against CSRF, and hands the principal to the handler.

```typescript
import { createSignInGuard } from '@telperion/nest-pack/auth';

export const AdminGuard = createSignInGuard({
  inject: [SessionsService, AccountsService, AppConfig],
  resolve: async (request: Request, sessions: SessionsService, accounts: AccountsService) => {
    const session = await sessions.find(request.cookies['session']);
    const account = session && (await accounts.get(session.accountId));
    return account && { principal: { account, session }, authTime: session.authTime };
  },
  maxAge: 15 * 60 * 1000,
  allows: ({ account }, _request, _sessions, _accounts, config: AppConfig) =>
    account.emailVerified && config.adminEmails.has(account.email.toLowerCase()),
  header: 'x-admin',
  unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
  forbidden: () => new HttpException({ code: 'not_admin' }, HttpStatus.FORBIDDEN),
});

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  @Get('me')
  me(@AdminGuard.principal() admin: AdminSignIn) {}

  @Delete('people/:id')
  remove(@AdminGuard.principal() admin: AdminSignIn, @Param('id') id: string) {}
}
```

| Request | Answer |
| --- | --- |
| `resolve` finds no sign-in | **401** `unauthorized` |
| the sign-in's `authTime` is `maxAge` or older | **401** `unauthorized`: the user signs in again |
| the sign-in was issued before `revokedBefore`'s time for its principal | **401** `unauthorized`: the session was ended on the server |
| `allows` refuses the principal | **403** `forbidden` |
| not `GET`, `HEAD` or `OPTIONS`, and without `header` | **403** `forbidden` |
| otherwise | passes; the principal is on `@AdminGuard.principal()` and `AdminGuard.principalOf(request)` |

`authTime` is when the user last authenticated (like OIDC's `auth_time`), not when the session was last used, so a long session still asks for a fresh sign-in before the guarded routes.

#### The header against CSRF

A cross-site page can make the browser send a cookie with a form post, but it can't add a custom header without a CORS preflight, which the app does not allow. So requiring a header on writes keeps other sites from acting with the user's session. The client sends it with every write; with `@telperion/ng-pack/http`, [`apiHeadersInterceptor`](https://github.com/telperiontech/telperion/tree/main/libs/ng-pack/http#apiheadersinterceptoroptions-httpinterceptorfn) adds it to the requests of one API service.

#### Options

| Option | Default | Description |
| --- | --- | --- |
| `resolve` | | `(request, ...deps)`: `{ principal, authTime, issuedAt? }` (each a `Date` or epoch milliseconds), or `null`/`undefined`; may be async |
| `inject` | `[]` | Providers handed to `resolve`, `allows`, `revokedBefore` and `maxAge` |
| `maxAge` | any age | Milliseconds, or `(...deps) => number` read once when Nest creates the guard |
| `allows` | every principal | `(principal, request, ...deps)`: whether the principal may use the routes; may be async |
| `revokedBefore` | none revoked | `(principal, request, ...deps)`: the time (a `Date` or epoch milliseconds) before which the principal's sessions are revoked, or `null`/`undefined`; may be async |
| `header` | none | The header writes must carry, with any value |
| `unauthorized` | `'Unauthorized'` | The 401's message, or `(request) => HttpException` |
| `forbidden` | `'Forbidden'` | The 403's message, or `(request) => HttpException` |

#### Ending sessions on the server

A sealed cookie session carries everything itself, so clearing it in one browser does not end a copy of it elsewhere. `revokedBefore` ends them on the server: the app keeps one time per user (e.g. `signedOutAt` on the account), sets it on a "sign out everywhere" or when an admin removes the user, and the guard refuses every sign-in issued before it with **401** `unauthorized`.

```typescript
export const AdminGuard = createSignInGuard({
  inject: [SessionsService, AccountsService],
  resolve: async (request: Request, sessions: SessionsService, accounts: AccountsService) => {
    const session = sessions.unseal(request.cookies['session']);
    const account = session && (await accounts.get(session.accountId));
    return account && { principal: { account, session }, authTime: session.authTime, issuedAt: session.issuedAt };
  },
  revokedBefore: ({ account }) => account.signedOutAt,
});
```

`issuedAt` is when the session was issued; without it the guard compares `authTime`. A session renewed without a new sign-in gives its own `issuedAt`, so it outlives a revocation only when it was renewed after it. The check runs before `allows`, and `recent()` guards keep it.

#### A more recent sign-in for sensitive routes

Key changes and money moves can ask for a sign-in younger than the panel's own `maxAge`. `recent()` makes a guard of the same options with its own `maxAge` and, optionally, its own `unauthorized`, so the client can tell "sign in again" apart from "not signed in". It checks everything the first guard checks, so a route needs only one of them; read its principal with its own `principal()`.

```typescript
export const RecentAdminGuard = AdminGuard.recent({
  maxAge: 5 * 60 * 1000,
  unauthorized: () => new HttpException({ code: 'recent_sign_in_required' }, HttpStatus.UNAUTHORIZED),
});

@Post('keys/:id/rotate')
@UseGuards(RecentAdminGuard)
rotate(@RecentAdminGuard.principal() admin: AdminSignIn) {}
```

Without `unauthorized`, the recent guard answers as the first one does. `recent()` is a static method, so a guard class that extends the created one (`class AdminGuard extends createSignInGuard({ … })`) has it too.

### Create API Key Guard

`createApiKeyGuard` makes a guard for machine clients that send one of many API keys as `Authorization: Bearer <key>`, e.g. the keys a tenant makes for its products. The app stores only each key's hash; the guard hashes the presented key (SHA-256 in hex by default) and `find` looks the hash up, e.g. through a unique index. Unlike `createBearerTokenGuard` (one fixed token), the keys live in the database and each belongs to something: the guard hands that to the handler.

```typescript
import { createApiKeyGuard } from '@telperion/nest-pack/auth';
import { randomToken, sha256 } from '@telperion/node-utils/crypto';

// Making a key: show it once, keep its hash and a short prefix to tell keys apart
const key = `pdk_${tenantId}_${randomToken(32)}`;
await keys.save({ tenantId, hash: sha256(key, 'hex'), prefix: key.slice(0, 16) });

export const ProductKeyGuard = createApiKeyGuard({
  inject: [getRepositoryToken(TenantApiKey)],
  format: /^pdk_[a-z0-9-]+_[A-Za-z0-9_-]{43}$/,
  find: (hash, _request, keys: Repository<TenantApiKey>) => keys.findOneBy({ hash, revokedAt: IsNull() }),
  touch: (key, _request, keys: Repository<TenantApiKey>) => keys.update(key.id, { lastUsedAt: new Date() }),
  unauthorized: () => new HttpException({ code: 'invalid_api_key' }, HttpStatus.UNAUTHORIZED),
});

@Controller('v1/subscriptions')
@UseGuards(ProductKeyGuard)
export class SubscriptionsController {
  @Get()
  list(@ProductKeyGuard.entity() key: TenantApiKey) {}
}
```

| Request | Answer |
| --- | --- |
| no `Authorization: Bearer` header | **401** `unauthorized` |
| a key that doesn't match `format` | **401** `unauthorized`, without calling `find` |
| `find` gives `null` or `undefined` (unknown or revoked) | **401** `unauthorized` |
| otherwise | passes; the entity is on `@ProductKeyGuard.entity()` and `ProductKeyGuard.entityOf(request)`, and `touch` runs |

The key is found by its hash, so the lookup reveals nothing through its timing: guessing a stored hash needs the key itself. `touch` runs after the request passed and does not delay it; a failure is logged with Nest's `Logger`.

| Option | Default | Description |
| --- | --- | --- |
| `find` | | `(hash, request, ...deps)`: what the key belongs to, or `null`/`undefined`; may be async |
| `inject` | `[]` | Providers handed to `find` and `touch` |
| `format` | any key | A `RegExp` the key must match (no `g` or `y` flag) |
| `hash` | `sha256(key, 'hex')` | How a key becomes the stored hash |
| `touch` | none | `(entity, request, ...deps)`, e.g. to set the key's last use; not awaited |
| `unauthorized` | `'Unauthorized'` | The 401's message, or `(request) => HttpException` |

### Create Claim Bound Verifier

`createClaimBoundVerifier` makes a verifier for `createJwtAuthGuard` that binds a claim of the token to a value taken from the request. A token passes only when it verifies and `claim(payload)` equals `expected(request)` (`Object.is`); otherwise the guard answers **401**. Use it to keep tokens where they were issued: a tenant's token on the tenant's host, an organization's token on its routes, a device's token with its header.

The token itself is verified with the `JwtService` of `@nestjs/jwt` (with `verifyOptions`), or with the verifier under `verifier`.

```typescript
import { createClaimBoundVerifier, createJwtAuthGuard } from '@telperion/nest-pack/auth';

export const TenantTokenVerifier = createClaimBoundVerifier<TokenPayload>({
  claim: payload => payload.tenantId ?? null,
  expected: request => TenantResolver.of(request)?.id ?? null, // see createHostResolver
});

export const AuthGuard = createJwtAuthGuard<TokenPayload>({ verifier: TenantTokenVerifier });

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET })],
  providers: [TenantTokenVerifier, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
```

## Sign-In

### OIDC Sign-In

`OidcSignIn` is the browser's way through a sign-in at an OpenID provider, as full-page redirects: to the provider, back to the callback, and into the app. `OidcRelyingParty` of `@telperion/node-utils/oidc` talks to the provider; this class does what is left between the two routes:

- keeps the sign-in under way (`state`, `nonce`, the PKCE verifier and what the app carries along) in a sealed cookie, `HttpOnly`, `Secure` and `SameSite=Lax`, for one use: only the browser that started a sign-in can finish it, and nothing is stored on the server. Each sign-in has its own cookie, so several tabs can sign in at once
- checks the callback's `state` before it reads anything else the callback says
- ends every failure at `failed` with a reason the app can explain, a provider that can't be reached included, and logs what went wrong

Users, sessions, controllers, rate limits and API docs stay in the app.

```typescript
import { OidcSignIn, type SignInChallenge, SignInCodes } from '@telperion/nest-pack/sign-in';
import { OidcRelyingParty } from '@telperion/node-utils/oidc';

// What the app carries along, and the reasons of its own
export class SignIn extends OidcSignIn<{ challenge: SignInChallenge; next: string | null }, 'email_missing'> {}

// What a code for the web app is worth
export class Codes extends SignInCodes<{ userId: string; next: string | null }> {}

const signInProvider = {
  provide: SignIn,
  inject: [AppConfig, OidcRelyingParty, UsersService, Codes],
  useFactory: (config: AppConfig, provider: OidcRelyingParty, users: UsersService, codes: Codes) =>
    new SignIn({
      provider,
      cookie: { name: 'acme_sign_in', secret: config.cookieSecret, purpose: 'acme sign-in' },
      finished: async ({ identity }, { challenge, next }) => {
        if (!identity.email) {
          throw new OidcSignIn.Failed('email_missing');
        }
        const { id: userId } = await users.signIn(identity);

        return `https://app.example.com/auth/callback?${new URLSearchParams(await codes.issue(challenge, { userId, next }))}`;
      },
      failed: reason => `https://app.example.com/login?error=${reason}`,
    }),
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly signIn: SignIn,
    private readonly codes: Codes,
    private readonly sessions: SessionsService,
  ) {}

  @Get('login')
  login(@Query() { challenge, next }: LoginQuery, @Res() response: Response) {
    return this.signIn.start(response, { challenge: SignInCodes.challenge(challenge), next: next ?? null });
  }

  @Get('callback')
  callback(@Req() request: Request, @Res() response: Response) {
    return this.signIn.finish(request, response);
  }

  @Post('exchange')
  async exchange(@Body() { code, verifier }: ExchangeBody) {
    const { userId, next } = await this.codes.redeem({ code, verifier });

    return { accessToken: await this.sessions.start(userId), next };
  }

  @Get('logout')
  logout(@Res() response: Response) {
    return this.signIn.signOut(response, 'https://app.example.com/');
  }
}
```

- `start(response, state, params?)`: sends the browser to the provider. `state` is what `finished` and `failed` get back, as JSON; it is signed, not encrypted. Check a `next` page before you redirect to it: it comes from the URL. `params` adds parameters to the provider's page for this sign-in, e.g. `{ prompt: 'login' }` to sign in as someone else
- `finish(request, response)`: the provider's callback. Exchanges the code and verifies the identity, then sends the browser where `finished` says
- `signOut(response, homeUrl, unavailableUrl = homeUrl)`: sends the browser to the provider's sign-out, which sends it back to `homeUrl`; to `unavailableUrl` when the provider has none or can't be reached. The relying party needs `providerLogout: true`, and the app ends its own session before

`finished` and `failed` also receive the response, e.g. to set or clear a session cookie; the redirect is sent after them.

#### A code for the web app

A web app that keeps its own session gets it with a single-use code: `finished` puts the code in the web app's address, and the web app posts it back. The cookie does not cover this last leg. A code alone signs in whoever opens the address, so somebody could finish a sign-in of their own and send the unopened link to another person, who then works in the sender's account (login CSRF).

`SignInCodes` binds the code to the browser that began the sign-in, as in PKCE:

1. The web app makes a random `verifier`, keeps it, and opens `/auth/login?challenge=…` with its SHA-256 as base64url
2. `SignInCodes.challenge(value)` checks the challenge, with a **400** for a missing or malformed one. `issue` takes only a checked challenge, also in the types
3. `issue(challenge, grant)` stores the hash of a new code and answers `{ code, challenge }`, the query of the web app's address. The challenge tells the web app which verifier to use when several tabs sign in at once
4. `redeem({ code, verifier })` answers the grant, once. It answers **401** for an unknown, used or expired code and for another browser's verifier, always with the same message; a wrong verifier spends the code too. A missing or malformed value is a **400** and spends nothing

The challenge is a hash and may be in an address. The verifier must never be in an address or a log.

The app keeps the codes, in a `store` of two methods:

```typescript
const codes = new Codes({
  store: {
    add: code => repository.insert(code), // { codeHash, challenge, grant, expiresAt }
    // Deleting spends the code: of two requests at once, only one deletes a row
    take: async codeHash => {
      const code = await repository.findOneBy({ codeHash });
      const { affected } = await repository.delete({ codeHash });

      return affected === 1 ? code : null;
    },
  },
  lifetime: 60_000, // the default
});
```

`take` must give a code to one caller only, so a read followed by a delete is not enough by itself: count the deleted rows, or use `DELETE … RETURNING`. Codes nobody redeems stay in the store: delete the ones past `expiresAt` from time to time.

An app that sets a session cookie in `finished` hands out no code and needs none of this.

#### Reasons

| Reason | When |
| --- | --- |
| `access_denied` | The person declined at the provider |
| `expired` | The browser has no such sign-in under way: it took longer than `cookie.lifetime` (default 10 minutes), was finished already, or started in another browser. `failed` gets `null` as the state when the cookie is gone |
| `failed` | Anything else, e.g. the provider can't be reached or its answer can't be trusted; the log says what |
| your own | `finished` threw an `OidcSignIn.Failed` with it |

The cookie's `path` (default `'/auth'`) must cover both routes. Requires Express with `cookie-parser` (`bootstrapService` sets it up), and a provider that answers in the callback's query: a `SameSite=Lax` cookie does not come along on `response_mode=form_post`. For tests, `TestOidcProvider` of `@telperion/node-utils/testing/oidc` signs people in without a browser.

## Refresh Tokens

### Refresh Rotation

`RefreshRotation` is the rule of refresh tokens that work once. Each use gives a new token. An old one that comes back has two explanations: an answer got lost or two tabs asked at once, or somebody copied it. The rule tells them apart:

| An old token comes back | within a minute (`overlap`) | later |
| --- | --- | --- |
| and its successor was never used | the same successor again | another successor; the unused one stops working |
| and its successor was used | `refused`: the session goes on | `ended` |

It has no database, no cookie and no lifetime: it takes what the session's row holds and the presented token, and answers what to save and send.

```ts
import { deriveKey } from '@telperion/node-utils/crypto';
import { RefreshRotation } from '@telperion/nest-pack/refresh-tokens';

const rotation = new RefreshRotation({ key: deriveKey(config.secret, 'my-app refresh-token') });

// At the sign-in
const { token, state } = rotation.issue(session.id);

// POST /auth/refresh
const id = rotation.sessionOf(presented); // null: not a token of this app

const answer = await db.transaction(async manager => {
  const row = await manager.findOne(SessionRecord, { where: { id }, lock: { mode: 'pessimistic_write' } });
  const verdict = rotation.rotate(id, row.refresh, presented);

  if (verdict.verdict === 'renewed') await manager.update(SessionRecord, id, { refresh: verdict.state });
  if (verdict.verdict === 'ended') await manager.delete(SessionRecord, id);

  return verdict;
});
```

- **Lock the row** (`SELECT … FOR UPDATE`), in one transaction with the write. Two requests at once must not both see the old state.
- **`refused` keeps the cookie.** Answer 401 with a code of its own: the browser holds the newer token by now. A client that uses `@telperion/app-kit/session` throws for it, and answers `null` only when the session is over.
- **`ended`** ends the session: delete the row, clear the cookie, answer 401.
- **An error of the database is a 5xx**, never a 401, or a short outage signs everybody out.
- The row holds no token (`generation`, `nonce`, `previousNonce`, `rotatedAt`), and nobody can make one of it without the key. To change the key pass several: the first one signs, all of them are accepted.

## Access

### Create Access Guard
Creates a guard for routes about one entity, e.g. a project in `/projects/:projectId/...`. The guard resolves the caller's access to the entity in a route parameter (or a fixed or computed `id`), then checks the route's requirements:

- missing or malformed parameter (`validate`): **404**
- no access (`resolve` gives `null` or `undefined`): **404**, so callers can't probe which ids exist (or **403**, see `noAccess`)
- access that does not meet every requirement of the route (`allows`): **403**
- otherwise the request passes, and the access is kept on the request

```typescript
import { createAccessGuard } from '@telperion/nest-pack/access';
import { isUUID } from 'class-validator';

export const ProjectAccessGuard = createAccessGuard({
  param: 'projectId', // the route parameter
  validate: isUUID, // malformed ids answer 404 without a lookup
  inject: [ProjectAccessService], // providers passed to resolve, like a factory provider's inject
  resolve: (projectId, request: AuthenticatedRequest, access) => request.actor && access.of(request.actor, projectId),
  allows: (access, permission: ProjectPermission) => access.permissions.has(permission),
  notFound: 'Project not found', // default 'Not Found'
  forbidden: 'Missing project permission', // default 'Forbidden'
});

@Controller('projects/:projectId/items')
@ProjectAccessGuard.require('project.view') // controller-wide requirements
export class ItemsController {
  @Post()
  @ProjectAccessGuard.require('items.edit') // replaces the controller's requirements
  create(@ProjectAccessGuard.access() access: ProjectAccess, @Body() body: CreateItemDto) {
    // access: what resolve returned for this request
  }
}
```

The guard class has:
- `require(...requirements)`: route or controller decorator that applies the guard (`UseGuards`) and sets the requirements (`SetMetadata`). A method's requirements replace its controller's; with no requirements any resolved access passes
- `access()`: parameter decorator giving the resolved access. It throws (500) on routes without the guard
- `accessOf(request)`: the resolved access of a request, e.g. in an interceptor; `undefined` when the guard did not let it through
- `requirementsOf(handler, controller)`: the requirements of a route, to list routes with their requirements (see below)

Types are inferred: `require` accepts only the `allows` requirement type, and the `inject` providers arrive typed in `resolve` (string and symbol tokens arrive as `unknown`; annotate those parameters).

Nest creates the guard in the module of the controller using it, so its `inject` providers must be available there. To give the guard its own class name, extend it:

```typescript
@Injectable()
export class ProjectAccessGuard extends createAccessGuard({ /* ... */ }) {}
```

HTTP only: the guard reads `request.params`, or the body or query string (see below).

#### Reading the id from the body or query string

`from` picks where `param` is read: `'params'` (default), `'body'` or `'query'`. With a list, the first source holding a string value is used, e.g. for endpoints that take the id in the path or, without a route parameter, in the body:

```typescript
export const ProjectMemberGuard = createAccessGuard({
  param: 'projectId',
  from: ['params', 'body'], // /projects/:projectId/..., or { "projectId": "..." } in the body
  validate: isUUID,
  inject: [ProjectsService],
  resolve: (projectId, request: AuthenticatedRequest, projects) => projects.membershipOf(request.user, projectId),
  allows: () => true,
});
```

A missing or non-string value answers **404**, like a malformed one; this includes a repeated query parameter (`?projectId=a&projectId=b`), which arrives as an array. Hand-written guards often answer 400 for a missing id instead; the guard keeps 404 so every failed lookup looks the same. The body is read as parsed by Nest's body parser, before any `ValidationPipe` runs.

#### A fixed or computed id

Services bound to one entity, e.g. only the `'botc'` group, pass `id` in place of `param`: a string, or a function computing the id from the request.

```typescript
export const GroupAccessGuard = createAccessGuard({
  id: 'botc', // or: request => request.user?.groupSlug
  inject: [GroupsService],
  resolve: (slug, request: AuthenticatedRequest, groups) => groups.membershipOf(request.user, slug),
  allows: (membership, permission: GroupPermission) => membership.permissions.has(permission),
});
```

Give exactly one of `param` and `id` (a type error otherwise, and `createAccessGuard` throws); `from` goes only with `param`. A function returning `null` or `undefined` answers **404**, like a missing parameter, and `validate` checks its result too.

#### 403 instead of 404

The 404 for "no access" hides which ids exist. When the entities are public anyway (e.g. group slugs), `noAccess: 'forbidden'` answers **403** `forbidden` when `resolve` finds no access. A missing or malformed id still answers 404.

```typescript
export const GroupAccessGuard = createAccessGuard({
  param: 'slug',
  noAccess: 'forbidden', // default 'not-found'
  // ...
});
```

#### Listing routes with their requirements

`requirementsOf(handler, controller)` gives the requirements the guard checks on a route: the method's when it has `require(...)`, else the controller's, else `[]`. It reads the metadata `require` sets, so code that lists routes (a spec that proves a route table, docs, an OpenAPI extension) does not record the requirements a second time. Each guard reads only its own `require`: two guards on one route keep their requirements apart.

```typescript
import { MetadataScanner } from '@nestjs/core';

const routes = new MetadataScanner()
  .getAllMethodNames(ItemsController.prototype)
  .map(name => ({
    name,
    requirements: ProjectAccessGuard.requirementsOf(Reflect.get(ItemsController.prototype, name), ItemsController),
  }));
// [{ name: 'create', requirements: ['items.edit'] }]; a method without its own require(...) lists ['project.view']
```

The result is typed by the guard's requirement type (`readonly ProjectPermission[]` here). Inside a guard or interceptor, pass `context.getHandler()` and `context.getClass()`.

#### Example: two guards, a few lines each

A project guard, where the access is an object with permissions and only the owner of the token's actor may see the project:

```typescript
export const ProjectAccessGuard = createAccessGuard({
  param: 'projectId',
  validate: isUUID,
  inject: [ProjectAccessService],
  resolve: (projectId, request: AuthenticatedRequest, access) => request.actor && access.of(request.actor, projectId),
  allows: (access, permission: ProjectPermission) => access.permissions.has(permission),
  notFound: 'Project not found',
  forbidden: 'Missing project permission',
});
```

An organization guard, where the access is the set of permissions a user holds in the organization, checked against the database instead of the token:

```typescript
export const OrgAccessGuard = createAccessGuard({
  param: 'orgId',
  validate: isUUID,
  inject: [OrganizationsService],
  resolve: (orgId, request: AuthenticatedRequest, organizations) =>
    request.actor?.type === 'user' ? organizations.permissionsIn(request.actor.id, orgId) : null,
  allows: (held, permission: OrgPermission) => held.has(permission),
  notFound: 'Organization not found',
  forbidden: 'Missing organization permission',
});
```

Each replaces a hand-written guard class with the same steps: reading the metadata, checking the parameter, the 404 and 403 answers, and the parameter decorator.

## Host

### Create Host Resolver

`createHostResolver` creates a middleware that resolves each request's host to an entity before guards and routes run, e.g. the tenant of `acme.example.com` in a multi-tenant app:

- `resolve` gives an entity: it is kept on the request, read with `@Resolver.resolved()` or `Resolver.of(request)`
- `resolve` gives `null`: a host served without an entity (e.g. the base domain), kept as `null`
- `resolve` gives `undefined`: **404** `notFound`, before any guard (sign-in included) runs; errors `resolve` throws answer as they are

`resolve` receives the `inject` providers after the host and the request. The host is Express' `request.hostname` (set `trust proxy` behind a proxy) or else the `Host` header without its port, in lower case; `host` reads it otherwise. `property` keeps the entity under a request property of your choice instead of a symbol. `subdomainOf` of `@telperion/js-utils/url` reads the label of a tenant host.

```typescript
import { createHostResolver } from '@telperion/nest-pack/host';

export const TenantResolver = createHostResolver({
  inject: [TenantsService],
  // null for example.com itself, the tenant of <slug>.example.com, undefined (404) for anything else
  resolve: (host, _request, tenants: TenantsService) => tenants.byHost(host),
});

@Module({ providers: [TenantsService, TenantResolver] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantResolver).exclude('health').forRoutes('*path');
  }
}

@Controller('settings')
export class SettingsController {
  @Get()
  settings(@TenantResolver.resolved() tenant: Tenant | null) {}
}
```

## Webhooks

### Raw JSON Body

`@RawJsonBody()` gives a webhook route the request body's bytes as they arrived and their parsed JSON, so it can check a signature over the exact bytes (e.g. with `verifyWebhook` of [`@telperion/node-utils/webhooks`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#webhooks)) and then read the payload. Create the app with Nest's `rawBody: true`; with `bootstrapService`, pass `application: { rawBody: true }`.

```typescript
import { RawJsonBody, type RawJson } from '@telperion/nest-pack/webhooks';
import { verifyWebhook } from '@telperion/node-utils/webhooks';

@Controller('webhooks')
export class WebhooksController {
  @Post('billing')
  @HttpCode(204)
  receive(@RawJsonBody({ limit: 64 * 1024 }) body: RawJson, @Headers() headers: Record<string, string>) {
    verifyWebhook({ headers, body: body.raw, secrets: this.config.webhookSecret });
    return this.events.handle(body.json);
  }
}
```

| Request | Answer |
| --- | --- |
| no raw body (not `application/json`, or the app lacks `rawBody: true`) | **400** |
| larger than `limit` bytes | **413** |
| not valid JSON | **400** |
| otherwise | the handler gets `{ raw: Buffer, json: unknown }` |

`limit` can only lower the app's body-parser limit (Express' default is 100 kB), which refuses larger bodies before the route runs. `json` is not validated: check its shape before use.

## Signing Keys

### Signing Keys Module
A service's RS256 token signing keys (an identity provider's ID and access tokens, say), kept in its database and rotated on a schedule without downtime:

- A new key is **published** in the JWKS at once and starts **signing** `SigningKeySchedule.LEAD` (20 minutes) later, so every verifier has it before the first token with its `kid` arrives. The very first key signs at once.
- The newest key that signs is **current**; a key **retires** when its successor takes over and stays published for `retentionMs`, then **expires** and its row is deleted.
- A successor is added `LEAD` before the current key has signed for `rotationMs`.
- Private keys are encrypted at rest with an `AesGcmCipher` (`@telperion/node-utils/crypto`), bound to their `kid`, so a database dump alone reveals nothing and a key copied into another row does not decrypt.
- Every instance loads the keys at bootstrap (the service does not start without a usable key), every minute and whenever another instance announces a change over Postgres `NOTIFY` on `signing_key_<name>`. Concurrent instances add each generation once (unique `generation`).

```typescript
import { SigningKeyRecord, SigningKeys, SigningKeysModule } from '@telperion/nest-pack/signing-keys';
import { AesGcmCipher } from '@telperion/node-utils/crypto';
import { PgNotifications } from '@telperion/node-utils/pg';

@Module({
  imports: [
    TypeOrmModule.forRoot({ /* … */ entities: [SigningKeyRecord /* , … */] }),
    SigningKeysModule.forRoot({
      imports: [ConfigModule],
      settings: {
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          name: 'idp',
          policy: { rotationMs: SigningKeysModule.rotationMs(process.env), retentionMs: days(2) },
          cipher: new AesGcmCipher(config.getOrThrow('SIGNING_KEY_ENCRYPTION_KEY')),
          legacyKey: SigningKeysModule.legacyKey(process.env),
          connect: PgNotifications.connector(config.getOrThrow('DATABASE_URL')),
        }),
      },
    }),
  ],
})
export class AppModule {}

// Signing and serving the keys
const { kid, privateKey } = await keys.signer();
const token = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid }).sign(privateKey);
const jwks = await keys.jwks(); // serve at /.well-known/jwks.json

// Verifying the service's own tokens locally
await jwtVerify(token, keys.verificationKeys);
```

- `retentionMs`: the longest a token signed by a retired key can still be checked against it (its lifetime, or longer where expired tokens still count, like an `id_token_hint`), plus clock skew
- `legacyKey`: the key the service signed with before keys lived in the database; it becomes the first key when the table is empty, so earlier tokens stay valid, and is ignored afterwards. `SigningKeysModule.legacyKey(env)` reads it from `JWT_PRIVATE_KEY` (base64 PKCS#8 PEM) and `JWT_KID`; `SigningKeysModule.rotationMs(env)` reads `SIGNING_KEY_ROTATION` (e.g. `30d`, default 30 days).
- `dataSource`: the name of the TypeORM data source holding the table, when it is not the default one
- `keys.status()` lists every key with its state; `keys.rotate(immediate)` adds a successor now, signing after `LEAD`, or at once with `immediate` (after a leak, say)

#### The `signing_key` table
The package ships the entity, not a migration: the service's own migration creates the table, whose names stay fixed so existing databases keep working (Postgres):

```sql
CREATE TABLE signing_key (
  kid          text        PRIMARY KEY,
  generation   integer     NOT NULL UNIQUE,
  private_key  text        NOT NULL, -- PKCS#8 PEM, encrypted: v1.<iv>.<tag>.<ciphertext>
  public_key   jsonb       NOT NULL, -- the JWK as served, kid, alg and use included
  created_at   timestamptz NOT NULL,
  activates_at timestamptz NOT NULL
);
```

#### Signing Keys Command
`signing-keys list` shows the keys and their states; `signing-keys rotate` adds a successor that signs after `LEAD`, `signing-keys rotate --now` one that signs at once. Running instances pick up the change right away.

```typescript
// cli.ts
import { runServiceCli } from '@telperion/nest-pack/cli';
import { SigningKeysCommand } from '@telperion/nest-pack/signing-keys';

void runServiceCli(AppModule, { 'signing-keys': SigningKeysCommand.command });
```

```text
$ node dist/cli.js signing-keys list
idp-2026-12-01-q3mX0v7a  #1  retired 2026-12-31T00:00:00.000Z, published until 2027-01-02T00:00:00.000Z
idp-2026-12-30-Zk81aPq0  #2  current  signs since 2026-12-31T00:00:00.000Z
```

#### Test Signing Keys
`TestSigningKeys.start(key?, name?)` gives started `SigningKeys` over an in-memory table for unit tests; `TestSigningKeys.pem(kid?)` a new RSA key, e.g. to sign tokens a service did not issue. Call `onApplicationShutdown()` when done.

```typescript
import { TestSigningKeys } from '@telperion/nest-pack/signing-keys/testing';

const keys = await TestSigningKeys.start();
```

## Relay

### Pg Relay Module
Runs an outbox relay ([`PgRelay` of `@telperion/node-utils/pg`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#outbox-relay)) in a service with TypeORM: from bootstrap to shutdown it polls the outbox table and hands its rows, in the order of the sequence column and never past the outbox watermark, to the consumers, each inside the transaction that moves its cursor.

```typescript
import { type PgRelayConsumer, PgRelayModule } from '@telperion/nest-pack/relay';

@Injectable()
export class MailQueue implements PgRelayConsumer {
  readonly name = 'mailer'; // its row in relay_cursor

  consume(manager: EntityManager, events: readonly Record<string, unknown>[]) {
    return manager.insert(MailRecord, events.map(MailQueue.mail)); // commits with the cursor's move
  }
}

@Module({
  imports: [
    TypeOrmModule.forRoot({ /* … */ }),
    PgRelayModule.forRoot({ imports: [MailModule], consumers: [MailQueue], table: 'outbox' }),
  ],
})
export class AppModule {}
```

- `consumers`: the injection tokens of the consumers, e.g. their classes; `imports` are the modules that export them. `PgRelayConsumer<E>` is a `PgRelay.Consumer` whose session is the transaction's `EntityManager`
- `table`, `column` (default `'seq'`): the outbox, for the watermark and the default source
- `source`: reads the outbox, e.g. entities with a repository: `{ read: (manager, { after, upTo, limit }) => manager.find(OutboxRecord, { where: { seq: And(MoreThan(after), LessThanOrEqual(upTo)) }, order: { seq: 'ASC' }, take: limit }), seq: event => event.seq }`. Without it the consumers get the rows as the driver gives them
- `poll` (default 1000 ms), `batch` (200), `restart` (5000 ms), `cursors` (`'relay_cursor'`), `dataSource` (the name of the TypeORM data source, when it is not the default one)
- A failed round (the database is away, a consumer rejects) is logged by the `PgRelay` logger and the relay starts again
- Every instance of the service may run it: one at a time feeds a consumer. Call `app.enableShutdownHooks()` so it stops at shutdown (`bootstrapService` does)
- The module exports the `PgRelay` and the `PgOutboxWatermark`; `PgRelayModule.CONSUMERS` is the token of the consumer list

The service's own migration creates the cursor table and one row per consumer; see [the relay's documentation](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#outbox-relay) for the table and for what the outbox' writers must keep to.

## Bootstrap

### Bootstrap Service
`bootstrapService(AppModule, options)` creates a service's Express app with the usual setup and starts it:

- `trust proxy` from `TRUST_PROXY` (read by `parseTrustProxy` of `@telperion/node-utils/env`; default `1`, the first hop)
- `helmet` without a `Content-Security-Policy`, signed cookies with `COOKIE_SECRET` (`cookie-parser`), CORS with credentials for the comma-separated `CORS_ORIGINS`, exposing the `exposedHeaders` (e.g. `['ETag']`); `cors` replaces it with Nest's CORS options or a per-request delegate (`application.cors` is applied later by Nest, so it can't change this one's answers)
- a global `ValidationPipe` with `whitelist` and `transform`
- the `handlers` before the body parsers and routes, on every path (e.g. `assets()` of a [SPA controller](#create-spa-controller)); a middleware class among the app's providers (e.g. an [npm registry](#create-npm-registry)) runs as the app's instance of it
- URI versioning with `apiVersion` (`'1'` puts every route under `/v1`), shutdown hooks
- `GET /health` answering `{ "status": "ok" }` (a [health check](#create-health-check) among the `handlers` asks the service's dependencies instead), and the API document (Swagger UI, bearer auth) at `/docs`

It listens on `PORT`, or else `defaultPort`, and answers the started app. Idle keep-alive connections stay open for `keepAliveTimeout` (default `120_000` ms, `bootstrapService.KEEP_ALIVE_TIMEOUT`), longer than the reverse proxy in front reuses them, so the proxy closes them, not the service; `headersTimeout` defaults to `keepAliveTimeout + 1_000`. The variables come from `env` (default `process.env`), read once the module is created, so after `ConfigModule.forRoot()` loaded its `.env` file. `docsPath`, `documentVersion`, `helmet`, `validation` (both over the defaults) and `application` (options of `NestFactory.create`) change the rest.

```typescript
// main.ts
import { bootstrapService } from '@telperion/nest-pack/bootstrap';

await bootstrapService(AppModule, {
  title: 'Accounts',
  description: 'OpenID Connect provider: accounts, sign-in, tokens.',
  defaultPort: 3000,
  handlers: [WebController.assets()],
});
```

## Health

### Create Health Check

`createHealthCheck` creates a middleware that answers `GET /health` from named checks of what the service depends on: its databases, Redis, a storage folder. All of them run at once, on every request:

| Checks | Status | Body |
| --- | --- | --- |
| all pass | **200** | `{ "status": "ok", "failing": [] }` |
| only `optional` ones fail | **200** | `{ "status": "degraded", "failing": ["cache"] }` |
| any other fails | **503** | `{ "status": "error", "failing": ["database"] }` |

```typescript
import { createHealthCheck } from '@telperion/nest-pack/health';

export const HealthCheck = createHealthCheck({
  inject: [DataSource, RedisClient],
  checks: (database: DataSource, redis: RedisClient) => ({
    database: () => database.query('SELECT 1'),
    cache: () => redis.ping(),
  }),
  optional: ['cache'], // the service works without it, only slower
});

@Module({ providers: [HealthCheck] })
export class AppModule {}

await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [HealthCheck] });
```

- `checks`: any number of named functions, made from the `inject` providers. A check passes when it returns or its promise resolves, and fails when it throws, rejects or takes longer than `timeout` (default `3000` ms). Convert an Observable with `firstValueFrom`
- `optional`: the checks the service works without. Every other check is required
- `path` (default `'/health'`): other paths pass through

The answer is public, so it says which checks fail and never why. The log does, once when a check starts failing (`database failed: connect ECONNREFUSED …`, `cache failed: no answer within 3000 ms`) and once when it recovers, not on every request.

As one of the `handlers` of [`bootstrapService`](#bootstrap-service) it answers before guards, rate limits and the service's own `/health`. Express only.

## SPA

### Create SPA Controller
`createSpaController(options)` serves a single-page app's build (Angular, React, …) from the service's own origin, the NestJS counterpart of go-kit's `spa`:

- the app's pages (`paths`, as `@Get()` takes them) answer with the build's `index.html`, with `Cache-Control: no-store`, a strict `Content-Security-Policy` (`contentSecurityPolicy`, default `createSpaController.CONTENT_SECURITY_POLICY`) and `Referrer-Policy: no-referrer`; `headers` adds or changes headers
- `transform(html, request, ...dependencies)` changes the HTML per request, e.g. adds a tenant's colours before `</head>`; `index.html` is read on each request, so a new build needs no restart
- while the build has no `index.html`, the pages answer **503** with the `unavailable` page and the error is logged
- `assets()` serves the build's files with `express.static`, no folder `index.html`, `.html` files with the page headers; `assets` changes the `express.static` options
  - names with a content hash, as Angular (`chunk-GST6CRB7.js`), Vite (`index-BkX3_a9Z.js`) and webpack (`main.8d3f1a2b.js`) write them, are cached for a year as `immutable`
  - other files (`icon.svg`, `main.js` of a development build) get `Cache-Control: no-cache`: browsers revalidate them on each use
  - `isHashed(file)` decides which are which; the default is `createSpaController.isHashed`

`transform` and `unavailable` receive the `inject` providers. `decorators` adds decorators to the controller, e.g. `ApiExcludeController()` of `@nestjs/swagger`.

```typescript
import { createSpaController } from '@telperion/nest-pack/spa';

export const WebController = createSpaController({
  root: join(import.meta.dirname, 'public', 'web'),
  paths: ['sign-in', 'sign-up', 'consent'],
  inject: [ThemeService],
  transform: (html, request, theme: ThemeService) => html.replace('</head>', `${theme.style(request)}</head>`),
  decorators: [ApiExcludeController()],
});

@Module({ controllers: [WebController], providers: [ThemeService] })
export class AppModule {}

// main.ts: the assets before the routes
await bootstrapService(AppModule, { title: 'Accounts', description: '…', defaultPort: 3000, handlers: [WebController.assets()] });
```

### Create Not Found Filter
`createNotFoundFilter(options)` answers a **404** with an HTML page when a browser opens the address, and with Nest's JSON for everyone else:

- a request that prefers HTML to JSON (`Accept: text/html,…`) gets `page(request, ...dependencies)` with status 404 and the headers of the SPA controller's pages; `contentSecurityPolicy` and `headers` change them for this page
- scripts (`*/*`, `application/json`, no `Accept`) keep the JSON they got before, also a route's own `NotFoundException` body
- both answers carry `Vary: Accept`; when `page` fails, the error is logged and the browser gets the JSON

`page` receives the `inject` providers. Without options the page is a short plain one (`createNotFoundFilter.PAGE`). It also works without a SPA controller.

```typescript
import { APP_FILTER } from '@nestjs/core';
import { createNotFoundFilter } from '@telperion/nest-pack/spa';

export const NotFoundFilter = createNotFoundFilter({
  inject: [Pages],
  page: (request, pages: Pages) => pages.notFound(),
});

@Module({ providers: [Pages, { provide: APP_FILTER, useClass: NotFoundFilter }] })
export class AppModule {}
```

## npm Registry

### Create npm Registry
`createNpmRegistry(options)` creates a self-hosted npm registry for a product's private packages, e.g. a commercial SDK that customers install with a token. Customers route the product's scope to the registry in `.npmrc`:

```ini
@acme:registry=https://npm.example.com/
//npm.example.com/:_authToken=${ACME_TOKEN}
```

The registry answers every request for its `url`'s host (and path), and passes every other request through to the app, so a host of its own (`npm.example.com`) runs next to the API in one service; `https://api.example.com/npm/` works too. It serves the npm protocol, with the scope's slash as `/` or `%2f`:

| npm command | Request | Who |
| --- | --- | --- |
| `npm ping` | `GET -/ping` | anyone |
| `npm whoami` | `GET -/whoami` (`username`, or `publisher`) | any token |
| `npm install`, `npm view` | `GET <name>`: the packument, private and revalidated by ETag (**304**) | readers of the package |
| `npm install` | `GET <name>/-/<unscoped>-<version>.tgz`: the tarball; `downloaded` records it | readers of the package |
| `npm publish` | `PUT <name>`: one version, **409** if it exists | the publish token |
| `npm dist-tag ls` | `GET -/package/<name>/dist-tags` | readers of the package |
| `npm dist-tag add`, `rm` | `PUT`, `DELETE -/package/<name>/dist-tags/<tag>` (`latest` can't be removed) | the publish token |

- **Scopes:** only packages of the `scopes` are served and published; others are not found (**404**), and publishing one answers **400**.
- **Immutable versions:** there is no unpublish, a version can't be published twice (**409**), and publishes run one at a time. The tarball is stored first and the version recorded after; when the record fails, the tarball is removed again. The publish body is checked: one version of the package in the URL with a semver version, one tarball matching its `length`, `dist.shasum` and `dist.integrity`, dist-tags pointing at it (`latest` when it names none).
- **Tokens:** `Authorization` is read as `Bearer <token>`, or `Basic` with the token as password (or user name), as Gradle and SwiftPM send it. The `publishToken` (at least 32 characters; without one publishing is refused) is the only one that publishes and changes dist-tags, compared in constant time. Any other token goes to `authenticate`, which gives the reader or nothing (**401** with a `WWW-Authenticate` challenge of the `realm`). `unauthorized` changes the messages npm shows, e.g. to name the product: `{ missing: 'Add your Acme token to .npmrc', invalid: 'This Acme token is invalid, revoked or expired' }`; a message left out keeps its default (`createNpmRegistry.UNAUTHORIZED`). After `lockout.attempts` failed tokens (20) within `lockout.window` (15 minutes), an IP gets **429** with `Retry-After`.
- **Entitlements:** `canRead(reader, name)` decides which packages a reader reads; others answer **404**, as unknown packages, so their existence is not revealed. The publisher reads every package.
- **Storage:** the product keeps the versions and dist-tags in an `NpmPackageStore` (e.g. two Postgres tables; `addVersion` records a version and its tags in one transaction and throws `NpmVersionExistsError` for a version that exists) and the tarballs in an `ArtifactStorage` (`put`, `createReadStream`, `exists`, `delete`, `checkWritable`): `FilesystemArtifactStorage` keeps them in a folder (a persistent volume), written atomically. `checkWritable()` of the injected registry asks the storage whether it can store new tarballs, for the app's health check. More than one replica needs storage they share (e.g. an S3-compatible `ArtifactStorage`); the lockout and the publish queue are per replica.
- **Downloads:** `downloaded(download)` records a reader's download (package, version, reader, IP, user agent) before the tarball is sent, e.g. to spot shared tokens; an error is logged and the install goes on.
- Bodies larger than `maxPublishBytes` (50 MiB) answer **413**. An `NpmRegistryError` thrown by a callback answers as it is; any other error answers **500** and is logged.

The callbacks receive the `inject` providers, like a factory provider's `useFactory`; `url`, `publishToken`, `store` and `artifacts` are read once, when the registry is created. `publisher`, `realm`, `unauthorized`, `maxPublishBytes` and `lockout` take a value, or a function of the same providers that reads it from the app's config (read once, too). The registry reads its own publish bodies, so mount it before the app's body parsers: in the `handlers` of [`bootstrapService`](#bootstrap-service), or with `app.use(NpmRegistry.handler(app))` before `listen()`. Express only; set `trust proxy` behind a proxy, as the host and the client IP come from `X-Forwarded-*` there.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createNpmRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/npm-registry';

export const NpmRegistry = createNpmRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmNpmStore],
  url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'), // https://npm.example.com/
  scopes: ['@acme'],
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name),
  username: customer => `customer-${customer.id}`,
  store: (_config, _tokens, store: TypeOrmNpmStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { missing: 'Add your Acme token to .npmrc: see https://docs.example.com/install' },
  maxPublishBytes: (config: ConfigService) => config.get('REGISTRY_MAX_PUBLISH_BYTES', createNpmRegistry.MAX_PUBLISH_BYTES),
});

@Module({ providers: [CustomerTokens, TypeOrmNpmStore, NpmRegistry], controllers: [HealthController] })
export class AppModule {}

// the app's own health check, e.g. for the orchestrator: fails when the volume is read-only
@Controller('health/registry')
export class HealthController {
  constructor(@Inject(NpmRegistry) private readonly registry: NpmRegistryMiddleware) {}

  @Get()
  check() {
    return this.registry.checkWritable().then(() => ({ status: 'ok' }));
  }
}

// main.ts: before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [NpmRegistry] });
```

#### Testing
`MemoryNpmPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/npm-registry/testing` keep the packages in memory, for tests and local development:

```typescript
import { MemoryArtifactStorage, MemoryNpmPackageStore } from '@telperion/nest-pack/npm-registry/testing';

const TestRegistry = createNpmRegistry({ ...options, store: () => new MemoryNpmPackageStore(), artifacts: () => new MemoryArtifactStorage() });
```

## Maven Registry

### Create Maven Registry
`createMavenRegistry(options)` creates a self-hosted Maven repository for a product's private packages, e.g. a commercial Android SDK (an AAR) or a JAR: the counterpart of [`createNpmRegistry`](#create-npm-registry) for Gradle and Maven, with the same tokens, entitlements and storage. Customers add it with their token as the password:

```kotlin
// settings.gradle.kts of a customer
dependencyResolutionManagement {
  repositories {
    exclusiveContent {
      forRepository {
        maven("https://maven.example.com/") {
          credentials {
            username = "token" // not looked at
            password = providers.gradleProperty("acmeToken").get() // ~/.gradle/gradle.properties
          }
        }
      }
      filter { includeGroupAndSubgroups("com.acme") }
    }
    google()
    mavenCentral()
  }
}
```

`exclusiveContent` keeps the product's group away from public repositories, and the names of the customer's other dependencies away from this one. Maven users put the token into a `<server>` of `settings.xml` with the id of the `<repository>`.

The registry answers every request for its `url`'s host (and path), and passes every other request through to the app.

| Request | Answer | Who |
| --- | --- | --- |
| `GET`, `HEAD <group>/<artifact>/maven-metadata.xml` | the published versions, written by the registry | readers of the package |
| `GET`, `HEAD <group>/<artifact>/<version>/<file>` | a POM, Gradle module metadata (`.module`), AAR, JAR, sources, signature (`.asc`) | readers of the package |
| either with `.md5`, `.sha1`, `.sha256`, `.sha512` | its checksum, also as `X-Checksum-*` headers of the file | readers of the package |
| `PUT` of a file or checksum | takes it as a part of a publish | the publish token |
| `PUT <group>/<artifact>/maven-metadata.xml` | ends the publish: the version becomes visible | the publish token |

Every answer needs a token, and conditional requests (`ETag`, `If-Modified-Since`, …) and ranges are answered, e.g. for a download Maven goes on with.

- **Groups:** the `groups` are served with their subgroups: `com.acme` also serves `com.acme.android`. Other groups are not found (**404**), and publishing to one answers **400**.
- **Tokens:** read from `Basic` (the password, whatever the user name) or `Bearer`. The `publishToken` (at least 32 characters) is the only one that publishes; any other goes to `authenticate`, which gives the reader or nothing (**401**). It is asked on every request, and resolving one package takes several, so it should be quick. After `lockout.attempts` failed tokens (20) within `lockout.window` (15 minutes), an IP gets **429**; each registry of an app counts its own.
- **Entitlements:** `canRead(reader, name)` decides by group and artifact id, `com.acme:sdk`. A package a reader may not read answers exactly as one that doesn't exist, and so does everything else that is not found. It is asked for every package, so a reader of an SDK also needs the packages of yours that it depends on.
- **Messages:** Gradle and Maven show the reason phrase of a status and not the body, so the message is in both (the reason phrase has ASCII characters only, and HTTP/2 has none: a proxy that speaks HTTP/2 to the client drops it). A `MavenRegistryError` thrown by a callback answers as it is; any other error answers **500** and is logged without the client's credentials.
- **Downloads:** `downloaded(download)` records a reader's download (package, version, file, reader, IP, user agent) before the file is sent: AARs, JARs and other content, not POMs, module metadata, checksums, signatures or the rest of an interrupted download. A client that has the file cached asks nothing.
- **Storage:** the product keeps the versions in a `MavenPackageStore` (`versions`, `version`, `addVersion`; e.g. a Postgres table with the files as JSON and a unique key on name and version, whose violation is thrown as `MavenVersionExistsError`) and the files in a `StreamedArtifactStorage`: an `ArtifactStorage` of the npm registry that also takes streams and reads ranges. `FilesystemArtifactStorage` is one, and both registries can share one folder: the keys begin with `maven/` and `npm/`. `checkWritable()` of the injected registry is for the app's health check.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createMavenRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/maven-registry';

export const MavenRegistry = createMavenRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmMavenStore],
  url: (config: ConfigService) => config.getOrThrow('MAVEN_PUBLIC_URL'), // https://maven.example.com/
  groups: ['com.acme'], // and com.acme.android, …
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name), // 'com.acme:sdk'
  store: (_config, _tokens, store: TypeOrmMavenStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { missing: 'Add your Acme token to the repository: see https://docs.example.com/install' },
});

@Module({ providers: [CustomerTokens, TypeOrmMavenStore, MavenRegistry] })
export class AppModule {}

// main.ts: before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [MavenRegistry] });
```

#### Publishing
Gradle's `maven-publish` and `mvn deploy` publish with the publish token as the password:

```kotlin
// build.gradle.kts of the library, e.g. an Android library with publishing { singleVariant("release") { withSourcesJar() } }
publishing {
  repositories {
    maven("https://maven.example.com/") {
      credentials {
        username = "publisher"
        password = providers.environmentVariable("REGISTRY_PUBLISH_TOKEN").get()
      }
    }
  }
}
```

- **Complete or not at all:** a client uploads file by file and ends with `maven-metadata.xml`. Until then nobody sees the version, and then it is checked: the POM is that of the version, and the JAR or AAR it names, every file the module metadata lists (with its size and digests) and every signed file are there. If not, the publish fails with the reason (**409**, or **400** for a wrong document) and its files are removed. A tool that does not upload `maven-metadata.xml` can't publish here.
- **Immutable versions:** the same files again are fine, so a repeated CI job passes when its build is reproducible. Another content, or one more file, answers **409**. There is no delete.
- **No snapshots:** their content changes, so `-SNAPSHOT` versions answer **400**. Give a pre-release a version of its own, e.g. `1.3.0-beta.1`.
- **At the same time:** `maven-metadata.xml` is written from the recorded versions, never taken from a client, so parallel publishes don't lose a version; `latest` and `release` are the version published last. Two publishes of one version don't mix: while one is under way, another content for one of its files answers **409**. One that broke off holds its version until `abandonedAfter` (10 minutes) passed without an upload, unless the files are the same.
- **One replica per publish:** what is uploaded but not yet published is known to the replica that took it, in memory. With several replicas, route publishes to one; a publish during a restart fails and is repeated, and the files it had stored stay behind in the storage.
- **Several modules:** each module of a build, e.g. the targets of a Kotlin Multiplatform library, is a package and becomes visible on its own.
- **Hostile input:** only the canonical path of a file has a meaning, so `..`, encoded separators and odd coordinates are refused. Files are streamed and measured as they come; those larger than `maxFileBytes` (256 MiB), or 4 MiB for a POM or module metadata, answer **413**, whether or not the request tells its size. XML must be UTF-8 without a document type, so there are no entities to expand, here or at a customer's.
- Node ends a request after its server's `requestTimeout`, 5 minutes by default: raise it when large files come over a slow line. A reverse proxy needs a body limit that fits `maxFileBytes`.
- Maven plugins are not supported as such: their group-level `maven-metadata.xml`, which finds a plugin by its prefix, is refused.

#### Testing
`MemoryMavenPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/maven-registry/testing` keep the packages in memory, for tests and local development:

```typescript
import { MemoryArtifactStorage, MemoryMavenPackageStore } from '@telperion/nest-pack/maven-registry/testing';

const TestRegistry = createMavenRegistry({ ...options, store: () => new MemoryMavenPackageStore(), artifacts: () => new MemoryArtifactStorage() });
```

Gradle resolves from `http://` only with `isAllowInsecureProtocol = true` on the repository.

## Swift Registry

### Create Swift Registry
`createSwiftRegistry(options)` creates a self-hosted Swift package registry for a product's private packages, e.g. a commercial iOS SDK: the counterpart of [`createNpmRegistry`](#create-npm-registry) and [`createMavenRegistry`](#create-maven-registry) for `swift` and Xcode, with the same tokens, entitlements and storage. It speaks the Swift Package Registry protocol (SE-0292, SE-0321, SE-0378, SE-0391). Customers set it for the product's scope and sign in with their token:

```bash
# in the folder of the customer's package, or with --global for all projects, e.g. an Xcode project without a Package.swift
swift package-registry set https://swift.example.com/ --scope acme
# asks for the token and keeps it in the Keychain, where Xcode finds it too
swift package-registry login https://swift.example.com/
```

```swift
// Package.swift of a customer
dependencies: [.package(id: "acme.sdk", from: "1.2.0")],
targets: [.target(name: "App", dependencies: [.product(name: "AcmeSdk", package: "acme.sdk")])]
```

In CI, `SWIFTPM_REGISTRY_TOKEN` gives a recent `swift` the token; others read `machine swift.example.com login token password <token>` from `~/.netrc` with `--netrc`, and `xcodebuild` with `-packageAuthorizationProvider netrc`.

The registry answers every request for its `url`'s host (and path), and passes every other request through to the app.

| Request | Answer | Who |
| --- | --- | --- |
| `GET`, `HEAD <scope>/<name>` | the published versions | readers of the package |
| `GET`, `HEAD <scope>/<name>/<version>` | the version's metadata, with the checksum and signature of its archive | readers of the package |
| `GET`, `HEAD <scope>/<name>/<version>/Package.swift` | the manifest, or with `?swift-version=` that of a tools version | readers of the package |
| `GET`, `HEAD <scope>/<name>/<version>.zip` | the source archive | readers of the package |
| `GET identifiers?url=<repository>` | the packages of a repository, by the `repositoryURLs` of their metadata | readers, of the packages they may read |
| `POST login` | **200** for a token that is good | everyone with a token |
| `PUT <scope>/<name>/<version>` | publishes the version | the publish token |

Every answer needs a token, and conditional requests and ranges are answered.

- **Scopes and names:** only packages of the `scopes` are served; others are not found (**404**), and publishing one answers **422**. Scopes and names are the same in upper and lower case, as the protocol has it: the callbacks and the store get them in lower case (`acme.sdk`).
- **Tokens:** read from `Bearer`, or `Basic` (the password, whatever the user name). The `publishToken` (at least 32 characters) is the only one that publishes; any other goes to `authenticate`, which gives the reader or nothing (**401**). It is asked on every request, and resolving one package takes several, so it should be quick. After `lockout.attempts` failed tokens (20) within `lockout.window` (15 minutes), an IP gets **429**; each registry of an app counts its own.
- **Entitlements:** `canRead(reader, name)` decides by scope and name. A package a reader may not read answers exactly as one that doesn't exist, also to a search by its repository.
- **Messages:** errors are problem details, whose `detail` `swift` and Xcode show. A `SwiftRegistryError` thrown by a callback answers as it is; any other error answers **500** and is logged without the client's credentials.
- **Downloads:** `downloaded(download)` records a reader's download of a source archive (package, version, reader, IP, user agent) before it is sent, not manifests, metadata or the rest of an interrupted download. A client that has the archive cached asks for it no more.
- **Storage:** the product keeps the versions in a `SwiftPackageStore` (`versions`, `version`, `packages`, `addVersion`; e.g. a Postgres table with the manifests and metadata as JSON and a unique key on name and version, whose violation is thrown as `SwiftVersionExistsError`) and the archives in a `StreamedArtifactStorage`, which can be the one of an npm or Maven registry: the keys begin with `swift/`. `checkWritable()` of the injected registry is for the app's health check.
- **HTTPS:** `swift package-registry login` signs in over HTTPS only, with a certificate the system trusts. It takes the address of the sign-in: a registry under a path needs all of it, e.g. `https://api.example.com/swift/login`, so a host of its own is simpler for customers. Over `http://`, e.g. in development, `swift` resolves with a token of a `.netrc` file, and publishes with `--allow-insecure-http`.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createSwiftRegistry, FilesystemArtifactStorage } from '@telperion/nest-pack/swift-registry';

export const SwiftRegistry = createSwiftRegistry({
  inject: [ConfigService, CustomerTokens, TypeOrmSwiftStore],
  url: (config: ConfigService) => config.getOrThrow('SWIFT_PUBLIC_URL'), // https://swift.example.com/
  scopes: ['acme'],
  publishToken: (config: ConfigService) => config.get('REGISTRY_PUBLISH_TOKEN'),
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canRead: (customer, name) => customer.packages.includes(name), // 'acme.sdk', in lower case
  store: (_config, _tokens, store: TypeOrmSwiftStore) => store,
  artifacts: (config: ConfigService) => new FilesystemArtifactStorage(config.getOrThrow('REGISTRY_STORAGE_PATH')),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { missing: 'Sign in with your Acme token: see https://docs.example.com/install' },
});

@Module({ providers: [CustomerTokens, TypeOrmSwiftStore, SwiftRegistry] })
export class AppModule {}

// main.ts: before the body parsers
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [SwiftRegistry] });
```

#### An XCFramework in the package
A package can hold its XCFramework, so customers download one archive with their token and nothing else:

```swift
// swift-tools-version:5.9
import PackageDescription

let package = Package(
  name: "sdk",
  platforms: [.iOS(.v15)],
  products: [.library(name: "AcmeSdk", targets: ["AcmeSdk"])],
  targets: [
    .target(name: "AcmeSdk", dependencies: ["AcmeCore"]), // e.g. @_exported import AcmeCore
    .binaryTarget(name: "AcmeCore", path: "AcmeCore.xcframework"),
  ]
)
```

The archive keeps the symbolic links that the frameworks of macOS need. Put a target around the binary one, as above: in a product of a binary target only, `swift run` does not find a dynamic framework on macOS, with or without a registry (Swift 6.4).

#### Publishing
```bash
# the token: machine swift.example.com login token password <the publish token>
swift package-registry publish acme.sdk 1.2.3 --url https://swift.example.com/ --metadata-path package-metadata.json --netrc --netrc-file publish.netrc --disable-keychain
```

`package-metadata.json` is optional: `description`, `author`, `licenseURL`, `readmeURL` and `repositoryURLs`, by which a customer who has the package as `.package(url:)` finds it with `--replace-scm-with-registry`.

- **Immutable versions:** the same archive with the same metadata again is fine, any other content answers **409**. There is no delete. Clients pin the checksums of the archive and of each manifest, so these are served byte for byte as they were published.
- **Complete or not at all:** a version is published in one request, and recorded only after its archive was checked. Of a refused or interrupted publish nothing stays, and any replica can take one.
- **What an archive needs:** one folder with a `Package.swift` that begins with its `swift-tools-version`, as `swift` makes it. `Package@swift-6.0.swift` has to begin with the tools version of its name, as `swift` would not find it otherwise. Paths and symbolic links that lead out of the package, two files with one name (upper and lower case are the same on macOS) and encrypted or ZIP64 archives answer **422** with the reason.
- **Signatures:** a signed publish (`--private-key-path`, `--cert-chain-paths` or `--signing-identity`) is served with its signature, which the clients check; the registry does not. A signature can be a header of several KB in the answer to the archive's request: a reverse proxy needs buffers for it. Unsigned packages are accepted with the warning `… is not signed`, unless the customer's settings refuse them.
- **Versions** are semantic versions; one that ends with `.zip` or `.json`, which the protocol could not tell from an address, answers **400**.
- **Hostile input:** archives are streamed and measured as they come; those larger than `maxArchiveBytes` (256 MiB) answer **413**, whether or not the request tells its size. Only manifests and symbolic links are unpacked, each up to a limit. The metadata may have 1 MiB, a signature 32 KiB.
- Node ends a request after its server's `requestTimeout`, 5 minutes by default: raise it when large archives come over a slow line. A reverse proxy needs a body limit that fits `maxArchiveBytes`.

#### Testing
`MemorySwiftPackageStore` and `MemoryArtifactStorage` of `@telperion/nest-pack/swift-registry/testing` keep the packages in memory, for tests and local development:

```typescript
import { MemoryArtifactStorage, MemorySwiftPackageStore } from '@telperion/nest-pack/swift-registry/testing';

const TestRegistry = createSwiftRegistry({ ...options, store: () => new MemorySwiftPackageStore(), artifacts: () => new MemoryArtifactStorage() });
```

## Docker Registry

### Create Docker Registry
`createDockerRegistry(options)` creates a read-only gate in front of a product's private container images, for images customers run themselves. They sign in with their token as the password (the user name is free) and pull:

```sh
docker login registry.example.com
docker pull registry.example.com/server:1.2.3
```

The images stay where they are, e.g. in GitHub's container registry, which can't give access per customer. The gate answers every request for its `url`'s host and passes every other request through to the app, so it runs next to the API in one service. It needs a host of its own: Docker knows no registry under a path.

| Request | Answer |
| --- | --- |
| `GET /v2/` (`docker login`) | **200** for a valid token |
| `GET`, `HEAD /v2/<name>/manifests/<tag or digest>` | the manifest or index, with `Docker-Content-Digest` |
| `GET`, `HEAD /v2/<name>/blobs/<digest>` | a link to the layer (**307**), or its content, streamed |
| any other method (`docker push`) | **405** `UNSUPPORTED` |
| the rest of the protocol (`tags/list`, `referrers`, `_catalog`) | **404** |

- **Tokens:** `authenticate(token)` gives the reader or nothing (**401** with a `Basic` challenge of the `realm`), and is asked on every request, so a token that ended stops the next pull, or the rest of a running one. `unauthorized` changes the messages (`createDockerRegistry.UNAUTHORIZED`), and a `DockerRegistryError` thrown by `authenticate` answers as it is, e.g. `new DockerRegistryError(403, 'DENIED', 'Your subscription ended on 1 May')`. Current Docker versions show only the status, not the message, for `docker login` and for a pull that begins with `HEAD`; skopeo shows the message. After `lockout.attempts` failed tokens (20) within `lockout.window` (15 minutes), an IP gets **429** with `Retry-After`. One pull with an ended token is several attempts.
- **Images:** `images` maps the names at the gate to repositories at the source, and `canPull(reader, name)` says which of them a reader may pull. Any other name is not found (**404**), in the same words whether it exists or not.
- **Released versions only:** `isReleased(tag, name)` says which tags are served, by default `1.2.3` and `v1.2.3` (`createDockerRegistry.VERSION_TAG`), not `latest`, `1.2`, `1.2.3-beta.1` or `main`. [The guarantee](#what-the-gate-guarantees) holds for digests too.
- **Source:** `GhcrImageSource` reads GitHub's container registry with a token of the product that may only read packages (`read:packages`), kept in the service. GitHub answers a layer with a signed, short-lived link, which is handed on, so layers never pass through the service. The registry's short-lived token is cached per repository. Another place is an `ImageSource` of your own: `manifest`, `blob` (a link, or a stream) and `tags`.
- **A source that fails** is never "not found": a limit is **429** (with the source's `Retry-After`), a timeout (`timeout`, 10 seconds) or its own **503** is **503**, and anything else, e.g. an unreachable source or a refused token of the product, **502**. The reason is in the service's log.
- **Pulls:** `downloaded(download)` records a pull (image, version, digest of the platform's image, reader, IP, user agent), once per image and not once per layer: when the client reads the image's config, which it does only for an image it doesn't have yet. The pull doesn't wait for it; an error is logged.
- **Secrets:** the customer's token, the product's token and signed links are in no log line and no error message of the gate. They are taken out of the errors of the product's callbacks as well (credentials of the request, and the query of links).

The callbacks receive the `inject` providers; `url`, `source`, `images`, `realm`, `unauthorized` and `lockout` are read once, when the registry is created. Mount it in the `handlers` of [`bootstrapService`](#bootstrap-service), or with `app.use(DockerRegistry.handler(app))` before `listen()`. Express only; set `trust proxy` behind a proxy, as the host and the client IP come from `X-Forwarded-*` there.

```typescript
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { createDockerRegistry, GhcrImageSource } from '@telperion/nest-pack/docker-registry';

export const DockerRegistry = createDockerRegistry({
  inject: [ConfigService, CustomerTokens],
  url: (config: ConfigService) => config.getOrThrow('REGISTRY_PUBLIC_URL'), // https://registry.example.com
  source: (config: ConfigService) => new GhcrImageSource({ token: config.getOrThrow('GHCR_TOKEN') }),
  images: { server: 'acme-corp/server', worker: 'acme-corp/worker' }, // registry.example.com/server → ghcr.io/acme-corp/server
  // looks the token up by its hash, checks its expiry and revocation
  authenticate: (token, _client, _config, tokens: CustomerTokens) => tokens.findValid(token),
  canPull: (customer, name) => customer.images.includes(name),
  downloaded: (download, _config, tokens: CustomerTokens) => tokens.recordDownload(download),
  realm: 'acme',
  unauthorized: { invalid: 'This Acme token is not valid any more: see https://docs.example.com/token' },
});

@Module({ providers: [CustomerTokens, DockerRegistry] })
export class AppModule {}

// main.ts
await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [DockerRegistry] });
```

#### What the gate guarantees
Everything it hands out, manifest or layer, belongs to an image a released tag leads to. The digest of a development build is not found, even for someone who knows it.

The gate learns what a tag leads to from the manifests as clients read them, so an ordinary pull costs nothing extra. A digest nobody led to yet (a reference pinned by digest after a restart, or at another replica) is looked for in the released tags, newest first. That reads the manifests of those tags once, and takes a few seconds for an image with very many versions.

- What was learnt is kept for an hour, in memory and per replica: a version withdrawn at the source can still be pulled by digest for that long.
- The list of tags is kept for a minute: a version pinned by digest can be not found that long after its release. By tag it is there at once.
- A layer that a development build shares with a released version is served, as it is part of the released one.
- A signed link works for whoever has it until it expires; how long that is, the source decides.

#### Testing
`MemoryImageSource` of `@telperion/nest-pack/docker-registry/testing` keeps images in memory, for tests and local development:

```typescript
import { MemoryImageSource } from '@telperion/nest-pack/docker-registry/testing';

const source = new MemoryImageSource(); // { linkTo: 'https://blobs.example.com' } answers layers with links
const { index, platforms, layers } = source.add('acme-corp/server', '1.2.3', { platforms: ['linux/amd64', 'linux/arm64'] });

const TestRegistry = createDockerRegistry({ ...options, source: () => source });
```

## Fetch

### Nest Fetch
`NestFetch.create(AppModule, options)` starts a Nest app on a fetch runtime: a browser's Service Worker, Cloudflare Workers, Deno or Bun. There is no server and no `listen()`: the runtime passes web `Request`s to `handle`, and Nest answers them with web `Response`s through a `FetchHttpAdapter`. Routes, guards (e.g. a [JWT auth guard](#create-jwt-auth-guard)), interceptors, pipes, exception filters and middleware work as on Express, with Nest's path syntax.

- `globalPrefix` puts every route under a path, e.g. the Service Worker's scope plus `api`; the other options are those of `NestFactory.create`
- `logger: console` and `abortOnError: false` by default: Nest's `ConsoleLogger` writes to `process.stdout`, and a start-up error rejects the returned promise instead of calling `process.abort()`
- requests reach Nest with Express' fields (`headers`, `query`, `params`, `body`, …; the web request is `raw`); JSON and URL-encoded bodies are parsed, other bodies are text
- replies are JSON, text or empty; a `HEAD` request runs `GET` routes

Not supported: streamed replies (`StreamableFile`, `@Sse()`, returned streams; they need Node streams), views, static assets, CORS (a fetch runtime usually answers its own origin), header and media-type versioning (URI versioning works) and cookies.

```typescript
// service-worker.ts
import 'reflect-metadata';
import { NestFetch } from '@telperion/nest-pack/fetch';

const nest = NestFetch.create(AppModule, { globalPrefix: new URL('api', self.registration.scope).pathname });

self.addEventListener('fetch', event =>
  event.request.url.startsWith(new URL('api/', self.registration.scope).href) &&
  event.respondWith(nest.then(({ handle }) => handle(event.request))),
);
```

To set the app up otherwise, create it with a `FetchHttpAdapter` yourself and call its `handle` once the app is initialized.

#### Bundling for a browser
Deno, Bun and Cloudflare Workers (with `nodejs_compat`) have the Node built-ins Nest imports. A browser does not: `FetchBundling` of `@telperion/nest-pack/fetch/node` lists what a bundler needs.

- `FetchBundling.nodeShims`: `http`, `util`, `crypto`, `async_hooks`, `perf_hooks`, `os`, `tls`, `stream` and `module`, each with the module of `@telperion/nest-pack/fetch/node` that stands in for it; alias both `name` and `node:name`
- `FetchBundling.optionalPackages`: packages Nest loads with `import()` only when used (`@nestjs/platform-express`, microservices, websockets, `class-validator`, `class-transformer`, `file-type`, `@nestjs/jwt`) and Node's `repl`; leave out the ones the app does not use
- `FetchBundling.nodeGlobals`: Node's globals Nest reads, `Buffer` (which `ValidationPipe` references), each as `[module, export]` of its stand-in; give them to webpack's `ProvidePlugin`
- `libphonenumber-js`: class-validator imports it for `IsPhoneNumber` alone; without that decorator, leave it out as well (about 206 KB minified)
- a Service Worker is one file: bundle dynamic imports eagerly and share no chunks with the page
- decorator metadata (`emitDecoratorMetadata`, or SWC's `decoratorMetadata`), with `reflect-metadata` imported first

```typescript
// webpack config of the Service Worker
import { FetchBundling } from '@telperion/nest-pack/fetch/node';
import { NormalModuleReplacementPlugin, ProvidePlugin } from 'webpack';

config.plugins.push(
  new NormalModuleReplacementPlugin(/^node:/, resource => (resource.request = resource.request.slice(5))),
  new ProvidePlugin(FetchBundling.nodeGlobals),
);
config.resolve.alias = {
  ...FetchBundling.nodeShims,
  // keep the ones the app uses, e.g. class-validator and class-transformer for ValidationPipe
  ...Object.fromEntries([...FetchBundling.optionalPackages, 'libphonenumber-js'].map(name => [name, false])),
};
config.module.parser = { javascript: { dynamicImportMode: 'eager' } };
config.optimization = { splitChunks: false, runtimeChunk: false };
```

webpack warns "Critical dependency: the request of a dependency is an expression" for `@nestjs/core` and `@nestjs/common`: their loaders of optional packages require by expression. The warnings are expected; the packages the app uses are bundled eagerly. Hide them with `ignoreWarnings: [{ module: /@nestjs[\\/](common|core)[\\/]/, message: /Critical dependency/ }]`.

The `crypto` stand-in hashes SHA-256 in plain JavaScript, so `safeEqual` of `@telperion/node-utils/crypto` and the [bearer token guard](#create-bearer-token-guard) work; `createHmac` (signed cookies) throws.

A Nest app with a JWT guard comes to about 145 KB gzipped this way and is ready about 25 ms after the worker starts.

## CLI

### Run Service CLI
`runServiceCli(AppModule, commands)` runs one command of a service's CLI (`node dist/cli.js <command> [args]`, e.g. inside the service's container): it starts the module without HTTP, runs the command named by the first argument, prints its answer (or the error, with exit code 1) and exits once all of it is written, so long output through a pipe arrives complete. A `CliCommand` receives the application context and the remaining arguments and answers the text to print.

```typescript
import { type CliCommand, runServiceCli } from '@telperion/nest-pack/cli';

const users: CliCommand = async (app, [email]) => JSON.stringify(await app.get(UsersService).byEmail(email));

void runServiceCli(AppModule, { users });
```

## Vite

### Nest Service
`nestService(options)` are the Vite plugins that build a service as ES modules for Node: `dist/main.js`, npm packages imported, source maps on. With `vite build --watch` it also runs the service and restarts it after each build.

```typescript
// vite.config.ts
import { nestService } from '@telperion/nest-pack/vite';
import swc from 'unplugin-swc';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    swc.vite(), // writes the decorator metadata that Nest needs
    nestService({
      entries: { main: 'src/main.ts', cli: 'src/cli.ts' },
      bundle: [/^@shop\//],
      inspect: process.env['INSPECT'],
    }),
  ],
});
```

| Option | |
| --- | --- |
| `entries` | The files to build, by their name in `dist`. Default: `{ main: 'src/main.ts' }`. Code they share is beside them, without a hash in its name |
| `bundle` | Packages to build in, such as workspace libraries that ship TypeScript |
| `inspect` | Where the debugger listens while watching, e.g. `0.0.0.0:9229` |
| `command` | What runs the service while watching. Default: `run-service` |

What the config sets under `build` wins over the plugin, e.g. `build: { emptyOutDir: false }`.

`run-service` is a command of the [dev-containers](https://github.com/telperiontech/telperion/tree/main/apps/dev-containers#services-that-a-watcher-restarts) image. It ends the service for certain, also at a breakpoint or with an open SSE stream, so the next one finds its ports free. Outside those containers use `command: 'node'`.

### Restart On Build
`restartOnBuild({ entry, inspect, command })` is the second half alone, for a build of your own.

## Licensing

### License Gate
`LicenseGate.run(start, requirement)` starts a service only under a valid offline license and closes it when the license runs out. It is built on `LicenseWatch` of [`@telperion/node-utils/license`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#license-keys) (Ed25519 keys `base64url(payload).base64url(signature)`, verified with public keys only):

- The key is verified before `start` is called, so before the app is created. A refusal is logged as fatal and thrown as the key's `LicenseError`, and `start` is never called. Without a key, the service starts only when `required` is `false`; a missing key that is required is refused as `malformed` (`LicenseGate.MISSING`). A key that is set is always verified.
- A valid key logs `Licensed to <licensee> until <ISO date>`, `licensee(license)` naming the licensee. The key itself is never logged.
- After the start, the key is verified again on the watch's timer (`recheckEvery`, one hour by default; `scheduler` for tests). On the first refusal (e.g. `expired`) the app is closed with `app.close()` and `process.exitCode` is set to 1.
- With a `grace` period (in ms, e.g. `days(14)`), the service still starts and keeps running for that long after the end of the license. A warning names the licensee, the end and the day the service stops.

The requirement holds the `key`, `required`, `licensee` and the `LicenseWatchOptions` (`trustedKeys`, `parse`, `grace`, `recheckEvery`, `scheduler`). `start` may return anything with `close()`: the app of `bootstrapService`, a Nest application context, … The verdicts go to a Nest `Logger` with the context `License`, or to the `logger` passed as the third argument (`log`, `fatal` and optionally `warn` for the grace period).

```typescript
// main.ts
import { bootstrapService } from '@telperion/nest-pack/bootstrap';
import { LicenseGate } from '@telperion/nest-pack/license';
import type { LicenseTerms } from '@telperion/node-utils/license';

interface License extends LicenseTerms {
  customer: string;
}

await LicenseGate.run(() => bootstrapService(AppModule, { title: 'Accounts', description: '…', defaultPort: 3000 }), {
  key: process.env['LICENSE_KEY'],
  required: process.env['DEPLOYMENT'] === 'on-premise',
  trustedKeys: [VENDOR_PUBLIC_KEY],
  parse: (payload): License => ({ ...payload, customer: String(payload['customer']) }),
  licensee: ({ customer }) => customer,
});
```

Vendors create the signing key pair and the license keys with `nu license keypair` and `nu license sign` of [`@telperion/node-utils`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#license-cli).

## Validation

### Trim
A class-transformer decorator that trims string values when a plain object becomes a DTO, so `'  '` fails `@IsNotEmpty()` and `' a@example.com '` passes `@IsEmail()`. Other values pass unchanged.

```typescript
import { Trim } from '@telperion/nest-pack/validation';
import { IsNotEmpty, MaxLength } from 'class-validator';

export class CreateProjectDto {
  @Trim()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;
}

app.useGlobalPipes(new ValidationPipe({ transform: true }));
```

`ValidationPipe` validates the transformed DTO either way; its `transform` option makes the handler receive the trimmed values too.

### Nullable
Marks a property that may be `null` but has to be sent. Its other validators run on everything except `null`, so a missing value still fails them; `@IsOptional()` lets both through.

```typescript
import { Nullable } from '@telperion/nest-pack/validation';
import { IsUUID } from 'class-validator';

export class MoveTaskDto {
  // null: no assignee. Leaving it out is an error
  @Nullable()
  @IsUUID()
  assigneeId!: string | null;
}
```

With `PartialType(MoveTaskDto, { skipNullProperties: false })` the field may be left out as well, and `null` stays allowed only where `@Nullable()` says so.

## Pagination

### Page Query
The query DTO of a paged list endpoint (`?page=2&pageSize=50&search=ada`), with class-validator and class-transformer decorators:

| Property | Rules | Default |
| --- | --- | --- |
| `page` | integer, at least 1 | `1` |
| `pageSize` | integer from 1 to 100 | `25` |
| `search` | optional string, at most 200 characters | |

Query values arrive as strings; `@Type(() => Number)` converts them, so use it with `ValidationPipe({ transform: true })`. Missing values keep their defaults.

Two static helpers go with it:
- `PageQuery.skipTake(query)`: `{ skip, take }` for the page, as TypeORM's and Prisma's options
- `PageQuery.likePattern(search)`: a `LIKE`/`ILIKE` pattern that contains the search text literally: `\`, `%` and `_` are escaped with `\`, and the text is wrapped in `%`

### Page
The response of a paged list endpoint: `{ items, total, page, pageSize }`. `Page.of(items, total, query)` creates it.

```typescript
import { Page, PageQuery } from '@telperion/nest-pack/pagination';

@Controller('users')
export class UsersController {
  @Get()
  async list(@Query() query: PageQuery): Promise<Page<User>> {
    const [items, total] = await this.users.findAndCount({
      where: query.search ? { name: ILike(PageQuery.likePattern(query.search)) } : {},
      order: { name: 'ASC' },
      ...PageQuery.skipTake(query),
    });

    return Page.of(items, total, query);
  }
}
```

Extend `PageQuery` to add filters, or to redeclare a property with other limits:

```typescript
export class UserPageQuery extends PageQuery {
  @IsOptional()
  @IsIn(['active', 'invited'])
  status?: 'active' | 'invited';
}
```

In an Angular client, `PagedQuery` of [`@telperion/ng-pack/pagination`](../ng-pack/pagination/README.md) sends this query: the page, the search and the filters of one form (`new PagedQuery<{ status: 'active' | 'invited' | null }>()`). It leaves an empty filter out, so declare filters `@IsOptional()`, and sends every value as a string (a checked checkbox as `true`), so convert the ones that are not strings.

#### Swagger

The package does not depend on `@nestjs/swagger`, so the properties carry no `@ApiProperty` decorators. Either:
- turn on the [Swagger CLI plugin](https://docs.nestjs.com/openapi/cli-plugin) for your DTOs; it reads the types and class-validator decorators, including those of `PageQuery` when your query class extends it (the plugin only annotates files matching its `dtoFileNameSuffix`, so extend it in such a file), or
- extend `PageQuery` and redeclare the properties with `@ApiPropertyOptional(...)` next to their validators.

For the response, declare a subclass per item type (e.g. `class UserPage extends Page<UserDto>` with `@ApiProperty({ type: [UserDto] }) declare readonly items: UserDto[]`) and use it in `@ApiOkResponse({ type: UserPage })`.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE)
