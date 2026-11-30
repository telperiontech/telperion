import type { CanActivate, InjectionToken, Type } from '@nestjs/common';

/**
 * The part of an HTTP request an access guard reads: the route parameters
 */
export interface AccessGuardRequest {
  params?: Record<string, unknown>;
}

/**
 * The instances of the injection tokens in {@link AccessGuardOptions.inject}, in order:
 * class tokens give their instance type, string and symbol tokens give `unknown` (annotate those parameters)
 */
export type InjectedDependencies<Tokens extends readonly InjectionToken[]> = {
  -readonly [Index in keyof Tokens]: Tokens[Index] extends abstract new (...args: never) => infer Instance ? Instance : unknown;
};

/**
 * Options of {@link createAccessGuard}
 */
export interface AccessGuardOptions<Access, Requirement, Request extends AccessGuardRequest, Tokens extends readonly InjectionToken[]> {
  /**
   * The route parameter holding the id of what is accessed, e.g. `'projectId'` for `/projects/:projectId/items`
   */
  param: string;

  /**
   * Checks the parameter's format before `resolve` runs, e.g. `isUUID` from class-validator.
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
   * Resolves the caller's access to what the parameter identifies; `null` or `undefined` when there is none
   * (no such entity, or the caller may not see it), which answers 404
   *
   * @param value The route parameter, after `validate`
   * @param request The HTTP request, e.g. with the authenticated user
   * @param dependencies The instances of the `inject` tokens
   */
  resolve: (value: string, request: Request, ...dependencies: InjectedDependencies<Tokens>) => Access | null | undefined | Promise<Access | null | undefined>;

  /**
   * Whether the access meets one requirement of the route, e.g. holds a permission. A route passes when the access meets all of them.
   */
  allows: (access: Access, requirement: Requirement) => boolean;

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
 * The guard class {@link createAccessGuard} returns
 */
export interface AccessGuardType<Access, Requirement> extends Type<CanActivate> {
  /**
   * Route or controller decorator: applies the guard and sets the requirements of the route.
   * A method's requirements replace its controller's. Without requirements, any resolved access passes.
   */
  require(...requirements: Requirement[]): MethodDecorator & ClassDecorator;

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
