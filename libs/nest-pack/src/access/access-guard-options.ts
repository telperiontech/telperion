import type { CanActivate, InjectionToken, Type } from '@nestjs/common';

/**
 * A part of an HTTP request an access guard can read the id from: the route parameters, the parsed body or the query string
 */
export type AccessGuardSource = 'params' | 'body' | 'query';

/**
 * The parts of an HTTP request an access guard reads (see {@link AccessGuardOptions.from})
 */
export interface AccessGuardRequest {
  params?: Record<string, unknown>;
  body?: unknown;
  query?: unknown;
}

/**
 * The instances of the injection tokens in {@link AccessGuardOptions.inject}, in order:
 * class tokens give their instance type, string and symbol tokens give `unknown` (annotate those parameters)
 */
export type InjectedDependencies<Tokens extends readonly InjectionToken[]> = {
  -readonly [Index in keyof Tokens]: Tokens[Index] extends abstract new (...args: never) => infer Instance ? Instance : unknown;
};

/**
 * What an access guard answers when `resolve` finds no access: **404** (`'not-found'`), so callers can't probe which ids
 * exist, or **403** (`'forbidden'`) for entities whose existence is public anyway
 */
export type AccessGuardNoAccess = 'not-found' | 'forbidden';

/**
 * An access guard reading the id from a request parameter
 */
export interface AccessGuardParamOptions {
  /**
   * The parameter holding the id of what is accessed, e.g. `'projectId'` for `/projects/:projectId/items`.
   * By default a route parameter; see `from` to read a body field or query parameter of that name.
   */
  param: string;

  /**
   * Where to read `param` from. With several sources, the first one holding a string value is used,
   * e.g. `['params', 'body']` for routes that take the id in the path or, without a route parameter, in the body.
   * A missing or non-string value (also a repeated query parameter, which arrives as an array) answers 404.
   *
   * @default 'params'
   */
  from?: AccessGuardSource | readonly AccessGuardSource[];

  id?: never;
}

/**
 * An access guard with a fixed or computed id
 */
export interface AccessGuardIdOptions<Request> {
  /**
   * The id of what is accessed: fixed, for services bound to one entity (e.g. `'botc'`), or computed from the request.
   * A computed `null` or `undefined` answers 404, like a missing parameter.
   */
  id: string | ((request: Request) => string | null | undefined);

  param?: never;
  from?: never;
}

/**
 * The options of {@link createAccessGuard} besides where the id comes from
 */
export interface AccessGuardBaseOptions<Access, Requirement, Request extends AccessGuardRequest, Tokens extends readonly InjectionToken[]> {
  /**
   * Checks the id's format before `resolve` runs, e.g. `isUUID` from class-validator.
   * Malformed values answer 404 without a lookup.
   *
   * @default accepts every string
   */
  validate?: (value: string) => boolean;

  /**
   * Providers `resolve` receives after the request, like `inject` of a factory provider
   */
  inject?: Tokens;

  /**
   * Resolves the caller's access to what the id identifies; `null` or `undefined` when there is none
   * (no such entity, or the caller may not see it), which answers 404 (see `noAccess`)
   *
   * @param value The id, after `validate`
   * @param request The HTTP request, e.g. with the authenticated user
   * @param dependencies The instances of the `inject` tokens
   */
  resolve: (value: string, request: Request, ...dependencies: InjectedDependencies<Tokens>) => Access | null | undefined | Promise<Access | null | undefined>;

  /**
   * Whether the access meets one requirement of the route, e.g. holds a permission. A route passes when the access meets all of them.
   */
  allows: (access: Access, requirement: Requirement) => boolean;

  /**
   * The answer when `resolve` finds no access; a missing or malformed id answers 404 either way
   *
   * @default 'not-found'
   */
  noAccess?: AccessGuardNoAccess;

  /**
   * Message of the 404 answer
   *
   * @default 'Not Found'
   */
  notFound?: string;

  /**
   * Message of the 403 answer
   *
   * @default 'Forbidden'
   */
  forbidden?: string;
}

/**
 * Options of {@link createAccessGuard}: where the id comes from (`param` or `id`), how to resolve the access, and how to check a requirement
 */
export type AccessGuardOptions<Access, Requirement, Request extends AccessGuardRequest, Tokens extends readonly InjectionToken[]> = AccessGuardBaseOptions<
  Access,
  Requirement,
  Request,
  Tokens
> &
  (AccessGuardParamOptions | AccessGuardIdOptions<Request>);

/**
 * The guard class {@link createAccessGuard} returns
 */
export interface AccessGuardType<Access, Requirement> extends Type<CanActivate> {
  /**
   * Route or controller decorator: applies the guard and sets the requirements of the route.
   * A method's requirements replace its controller's. Without requirements, any resolved access passes.
   */
  require(...requirements: Requirement[]): MethodDecorator & ClassDecorator;

  /**
   * The requirements a route has with this guard: its method's, when the method has `require(...)`, else its controller's, else none.
   * The same requirements the guard checks, for code that lists routes with their requirements (specs of a route table, docs, an OpenAPI extension).
   * Only this guard's `require(...)` counts: another guard's requirements on the same route are not included.
   *
   * ```typescript
   * ProjectAccessGuard.requirementsOf(ItemsController.prototype.create, ItemsController); // ['items.edit']
   * ```
   *
   * @param handler The route's method, e.g. `ItemsController.prototype.create` or `context.getHandler()`
   * @param controller The controller class, e.g. `ItemsController` or `context.getClass()`
   */
  requirementsOf(handler: Function, controller: Type): readonly Requirement[];

  /**
   * Parameter decorator: the access the guard resolved for this request.
   * Throws when the route does not use the guard.
   */
  access(...pipes: unknown[]): ParameterDecorator;

  /**
   * The access the guard resolved for a request, or `undefined` before the guard ran or when it did not let the request through
   */
  accessOf(request: object): Access | undefined;
}
