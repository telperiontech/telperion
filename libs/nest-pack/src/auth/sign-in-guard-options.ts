import type { CanActivate, HttpException, InjectionToken, Type } from '@nestjs/common';

/**
 * The parts of an HTTP request a sign-in guard reads itself: the method and the headers (for `header`)
 */
export interface SignInGuardRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * A sign-in {@link SignInGuardOptions.resolve} found for a request: who signed in, and when
 */
export interface SignIn<Principal> {
  /**
   * What the handler receives through `@Guard.principal()`, e.g. the account and the session
   */
  principal: Principal;

  /**
   * When the user last authenticated (entered a password, a passkey, …), like OIDC's `auth_time`,
   * not when the session was last used. A `Date` or milliseconds since the epoch.
   */
  authTime: Date | number;

  /**
   * When the session was issued, for {@link SignInGuardOptions.revokedBefore}: a `Date` or milliseconds since the
   * epoch. A session that is renewed without a new sign-in has a later `issuedAt` than its `authTime`.
   *
   * @default `authTime`
   */
  issuedAt?: Date | number;
}

/**
 * The time before which a principal's sessions are revoked, see {@link SignInGuardOptions.revokedBefore}:
 * a `Date`, milliseconds since the epoch, or `null`/`undefined` when none is revoked
 */
export type SignInRevocation = Date | number | null | undefined;

/**
 * How a sign-in guard answers a refusal: the message of Nest's own exception, or a function that
 * builds the exception for the request, e.g. one with a `{ code }` body of the app's API
 */
export type SignInGuardRefusal<Request> = string | ((request: Request) => HttpException);

/**
 * Options of {@link createSignInGuard}
 */
export interface SignInGuardOptions<Principal, Request extends SignInGuardRequest = SignInGuardRequest, Deps extends unknown[] = unknown[]> {
  /**
   * Providers handed to `resolve`, `allows`, `revokedBefore` and `maxAge`, e.g. `[SessionsService, AccountsService, AppConfig]`
   *
   * @default []
   */
  inject?: InjectionToken[];

  /**
   * Finds the request's sign-in, e.g. the session of its cookie and the account it belongs to;
   * `null` or `undefined` when there is none, which answers 401
   *
   * @param request The HTTP request
   * @param deps The instances of the `inject` providers
   */
  resolve: (request: Request, ...deps: Deps) => SignIn<Principal> | null | undefined | Promise<SignIn<Principal> | null | undefined>;

  /**
   * How old the sign-in (its `authTime`) may be, in milliseconds, like OIDC's `max_age`: an older one
   * answers 401, so the user signs in again. A function reads it from the `inject` providers, once
   * when Nest creates the guard.
   *
   * @default any age
   */
  maxAge?: number | ((...deps: Deps) => number);

  /**
   * Whether the principal may use the routes, e.g. whether its verified email address is in an
   * allow-list of the configuration; `false` answers 403
   *
   * @default allows every principal
   */
  allows?: (principal: Principal, request: Request, ...deps: Deps) => boolean | Promise<boolean>;

  /**
   * When the principal's sessions were revoked, e.g. the "signed out at" of the account that a sign-out everywhere or
   * an admin who removes the user sets: a sign-in issued before it (its `issuedAt`, else its `authTime`) answers 401,
   * so a stateless (sealed cookie) session can be ended on the server before it expires. `null` or `undefined` when
   * none is revoked.
   *
   * @default no session is revoked
   */
  revokedBefore?: (principal: Principal, request: Request, ...deps: Deps) => SignInRevocation | Promise<SignInRevocation>;

  /**
   * A header every request but `GET`, `HEAD` and `OPTIONS` must carry (with any value), else 403.
   * A cross-site page can't send a custom header without a CORS preflight, so it protects cookie
   * sessions against CSRF. The client sends it with its writes, e.g. `x-admin: 1`.
   *
   * @default no header is required
   */
  header?: string;

  /**
   * The answer without a sign-in, with one older than `maxAge`, or with a revoked one: **401**
   *
   * @default 'Unauthorized'
   */
  unauthorized?: SignInGuardRefusal<Request>;

  /**
   * The answer when `allows` refuses the principal or a write lacks `header`: **403**
   *
   * @default 'Forbidden'
   */
  forbidden?: SignInGuardRefusal<Request>;
}

/**
 * Options of {@link SignInGuardType.recent}: what the recent-sign-in guard changes; the rest stays as in its guard
 */
export interface RecentSignInOptions<Request extends SignInGuardRequest = SignInGuardRequest, Deps extends unknown[] = unknown[]> {
  /**
   * How old the sign-in may be, in milliseconds, see {@link SignInGuardOptions.maxAge}
   */
  maxAge: number | ((...deps: Deps) => number);

  /**
   * The answer without a sign-in or with an older one, e.g. a `recent_sign_in_required` code, so the client sends the
   * user through sign-in again
   *
   * @default the `unauthorized` of its guard
   */
  unauthorized?: SignInGuardRefusal<Request>;
}

/**
 * The guard class {@link createSignInGuard} returns
 */
export interface SignInGuardType<Principal, Request extends SignInGuardRequest = SignInGuardRequest, Deps extends unknown[] = unknown[]> extends Type<CanActivate> {
  /**
   * Parameter decorator: the principal the guard let through.
   * Throws when the route does not use the guard.
   */
  principal(...pipes: unknown[]): ParameterDecorator;

  /**
   * The principal the guard let through for a request, or `undefined` before the guard ran or when it refused the request
   */
  principalOf(request: object): Principal | undefined;

  /**
   * Creates a guard of the same options that needs a more recent sign-in, e.g. for key changes and money moves:
   * its own `maxAge` and, optionally, its own `unauthorized` answer. It checks everything its guard checks, so a route
   * needs only one of the two. It keeps its own principal: read it with the new guard's `principal()`.
   *
   * @param options The max age and the refusal of the new guard
   * @returns A new injectable guard class
   */
  recent(options: RecentSignInOptions<Request, Deps>): SignInGuardType<Principal, Request, Deps>;
}
