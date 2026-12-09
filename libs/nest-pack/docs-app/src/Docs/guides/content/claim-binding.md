## Binding a claim to the request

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

`TenantResolver` above is a host resolver: [Host resolution](./host) resolves the tenant of each request's host before the guard runs.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a real Nest app on [`NestFetch`](/nest-pack/fetch/nest-fetch): the verifier binds the token's `device` claim to the `X-Device-Id` header, and the global JWT guard verifies through it. The frame signs one token for the device `laptop` and sends it with different headers; each row shows what Nest answered.

<!-- demo: claim-binding -->
