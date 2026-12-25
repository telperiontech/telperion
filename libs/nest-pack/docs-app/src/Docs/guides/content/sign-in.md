## A recent sign-in of an allowed user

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

## The header against CSRF

A cross-site page can make the browser send a cookie with a form post, but it can't add a custom header without a CORS preflight, which the app does not allow. So requiring a header on writes keeps other sites from acting with the user's session. The client sends it with every write; with `@telperion/ng-pack/http`, `apiHeadersInterceptor` adds it to the requests of one API service.

## Options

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

## Ending sessions on the server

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

## A more recent sign-in for sensitive routes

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
