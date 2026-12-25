import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import type { RecentSignInOptions, SignIn, SignInGuardOptions, SignInGuardRequest, SignInGuardType, SignInRevocation } from './sign-in-guard-options';
import { injectDependencies } from '../internal/inject-dependencies';
import { refusal } from '../internal/refusal';

/**
 * #### Create Sign-In Guard
 *
 * Creates a guard for routes that need a recent sign-in of an allowed user, e.g. an admin panel's API
 * on a cookie session. `resolve` finds the request's sign-in through the app's own services, then:
 *
 * - no sign-in, or one whose `authTime` is older than `maxAge` (like OIDC's `max_age`): **401** `unauthorized`
 * - a sign-in issued before the time `revokedBefore` gives for its principal (e.g. a sign-out everywhere): **401** `unauthorized`
 * - a principal `allows` refuses (e.g. an email address that is not in the allow-list): **403** `forbidden`
 * - a request other than `GET`, `HEAD` and `OPTIONS` without the `header` (CSRF protection): **403** `forbidden`
 * - otherwise the request passes, and the principal is kept on the request for `@Guard.principal()`
 *
 * `resolve`, `allows`, `revokedBefore` and `maxAge` receive the `inject` providers, so the guard works with Nest's
 * dependency injection: provide it where its dependencies are. `maxAge` is read once, when Nest creates the guard. HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createSignInGuard } from '@telperion/nest-pack/auth';
 *
 * export const AdminGuard = createSignInGuard({
 *   inject: [SessionsService, AccountsService, AppConfig],
 *   resolve: async (request: Request, sessions: SessionsService, accounts: AccountsService) => {
 *     const session = await sessions.find(request.cookies['session']);
 *     const account = session && (await accounts.get(session.accountId));
 *     return account && { principal: { account, session }, authTime: session.authTime };
 *   },
 *   maxAge: 15 * 60 * 1000,
 *   allows: ({ account }, _request, _sessions, _accounts, config: AppConfig) =>
 *     account.emailVerified && config.adminEmails.has(account.email.toLowerCase()),
 *   revokedBefore: ({ account }) => account.signedOutAt,
 *   header: 'x-admin',
 *   unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
 *   forbidden: () => new HttpException({ code: 'not_admin' }, HttpStatus.FORBIDDEN),
 * });
 *
 * @Controller('admin')
 * @UseGuards(AdminGuard)
 * export class AdminController {
 *   @Delete('people/:id')
 *   remove(@AdminGuard.principal() admin: AdminSignIn, @Param('id') id: string) {}
 * }
 * ```
 *
 * For key changes and money moves, `recent()` makes a guard of the same options that needs a more recent sign-in,
 * with a refusal of its own so the client knows to send the user through sign-in again:
 *
 * ```typescript
 * export const RecentAdminGuard = AdminGuard.recent({
 *   maxAge: 5 * 60 * 1000,
 *   unauthorized: () => new HttpException({ code: 'recent_sign_in_required' }, HttpStatus.UNAUTHORIZED),
 * });
 * ```
 *
 * To give the guard a class name of its own (in stack traces, or to inject it), extend it:
 * `@Injectable() export class AdminGuard extends createSignInGuard({ ... }) {}`.
 * * * *
 * @param options How to find the sign-in, how old it may be, who is allowed, and the CSRF header
 * @returns An injectable guard class with `principal()`, `principalOf()` and `recent()`
 */
export function createSignInGuard<Principal, Request extends SignInGuardRequest = SignInGuardRequest, Deps extends unknown[] = unknown[]>(
  options: SignInGuardOptions<Principal, Request, Deps>,
): SignInGuardType<Principal, Request, Deps> {
  const { inject = [], resolve, maxAge = Infinity, allows = () => true, revokedBefore = () => null, header, unauthorized = 'Unauthorized', forbidden = 'Forbidden' } = options;
  const principalKey = Symbol('sign-in-guard:principal');

  @Injectable()
  class SignInGuard implements CanActivate {
    static readonly principal = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Principal =>
        SignInGuard.principalOf(context.switchToHttp().getRequest<object>()) ?? SignInGuard.notGuarded(),
    );

    /** Methods that need no `header`: they read, so a cross-site page gains nothing by sending them */
    private static readonly SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

    private readonly deps: Deps;
    /** The max age of a sign-in, in milliseconds */
    private readonly maxAge: number;

    constructor(...deps: unknown[]) {
      this.deps = deps as Deps;
      this.maxAge = typeof maxAge === 'function' ? maxAge(...this.deps) : maxAge;
    }

    /** A guard of the same options that needs a more recent sign-in, see {@link SignInGuardType.recent} */
    static recent(recentOptions: RecentSignInOptions<Request, Deps>): SignInGuardType<Principal, Request, Deps> {
      return createSignInGuard<Principal, Request, Deps>({ ...options, maxAge: recentOptions.maxAge, unauthorized: recentOptions.unauthorized ?? options.unauthorized });
    }

    static principalOf(request: object): Principal | undefined {
      return (request as Partial<Record<symbol, Principal>>)[principalKey];
    }

    /** Whether the request reads, or carries the `header` (any value); always true without a `header` */
    private static carriesHeader({ method, headers }: Request): boolean {
      return header === undefined || SignInGuard.SAFE_METHODS.has(method.toUpperCase()) || headers[header.toLowerCase()] !== undefined;
    }

    /** Whether the sign-in was issued before its principal's sessions were revoked; never without a revocation */
    private static revoked({ issuedAt, authTime }: SignIn<Principal>, revokedAt: SignInRevocation): boolean {
      return Number(issuedAt ?? authTime) < Number(revokedAt ?? -Infinity);
    }

    private static notGuarded(): never {
      throw new Error('The principal of a sign-in guard is read on a route without the guard; add `@UseGuards()` with it to the route or controller');
    }

    /** Whether the sign-in is younger than `maxAge` */
    private recent({ authTime }: SignIn<Principal>): boolean {
      return Date.now() - new Date(authTime).getTime() < this.maxAge;
    }

    canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();

      return Promise.resolve(resolve(request, ...this.deps))
        .then(signIn => {
          if (!signIn || !this.recent(signIn)) throw refusal<Request>(unauthorized, UnauthorizedException)(request);

          return Promise.all([signIn, revokedBefore(signIn.principal, request, ...this.deps)]);
        })
        .then(([signIn, revokedAt]) => {
          if (SignInGuard.revoked(signIn, revokedAt)) throw refusal<Request>(unauthorized, UnauthorizedException)(request);

          return Promise.all([signIn.principal, allows(signIn.principal, request, ...this.deps)]);
        })
        .then(([principal, allowed]) => {
          if (!allowed || !SignInGuard.carriesHeader(request)) throw refusal<Request>(forbidden, ForbiddenException)(request);

          Object.assign(request, { [principalKey]: principal });

          return true;
        });
    }
  }

  injectDependencies(SignInGuard, inject);

  return SignInGuard;
}
