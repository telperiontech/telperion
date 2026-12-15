import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  type InjectionToken,
  NotFoundException,
  SetMetadata,
  type Type,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import type { AccessGuardOptions, AccessGuardRequest, AccessGuardSource, AccessGuardType, InjectedDependencies } from './access-guard-options';
import { injectDependencies } from '../internal/inject-dependencies';

/**
 * #### Create Access Guard
 *
 * Creates a guard for routes about one entity, e.g. a project in `/projects/:projectId/...`.
 * The guard resolves the caller's access to the entity in a route parameter (or a body field or query parameter, see `from`;
 * or a fixed or computed `id`) and checks the route's requirements:
 *
 * - missing or malformed id (see `validate`): **404**
 * - no access (`resolve` gives `null`/`undefined`): **404**, so callers can't probe which ids exist
 *   (or **403** with `noAccess: 'forbidden'`)
 * - access that does not meet every requirement of the route (see `allows`): **403**
 * - otherwise the request passes, and the resolved access is kept on the request for `@Guard.access()`
 *
 * `resolve` receives the `inject` providers, like a factory provider's `useFactory`, so the guard works
 * with Nest's dependency injection: provide it where its dependencies are (e.g. in the module of the controllers using it).
 * HTTP only.
 *
 * * * *
 * Example:
 * ```typescript
 * import { createAccessGuard } from '@telperion/nest-pack/access';
 * import { isUUID } from 'class-validator';
 *
 * export const ProjectAccessGuard = createAccessGuard({
 *   param: 'projectId',
 *   validate: isUUID,
 *   inject: [ProjectAccessService],
 *   resolve: (projectId, request: AuthenticatedRequest, access) => request.user && access.of(request.user, projectId),
 *   allows: (access, permission: ProjectPermission) => access.permissions.has(permission),
 *   notFound: 'Project not found',
 * });
 *
 * @Controller('projects/:projectId/items')
 * export class ItemsController {
 *   @Post()
 *   @ProjectAccessGuard.require('items.edit')
 *   create(@ProjectAccessGuard.access() access: ProjectAccess, @Body() body: CreateItemDto) {}
 * }
 * ```
 *
 * To give the guard a class name of its own (in stack traces, or to inject it), extend it:
 * `@Injectable() export class ProjectAccessGuard extends createAccessGuard({ ... }) {}`.
 * * * *
 * @param options Which parameter to read (or the `id`), how to resolve the access, and how to check a requirement
 * @returns An injectable guard class with `require()`, `requirementsOf()`, `access()` and `accessOf()`
 * @throws When neither or both of `param` and `id` are given
 */
export function createAccessGuard<
  Access,
  Requirement,
  Request extends AccessGuardRequest = AccessGuardRequest,
  const Tokens extends readonly InjectionToken[] = [],
>(options: AccessGuardOptions<Access, Requirement, Request, Tokens>): AccessGuardType<Access, Requirement> {
  const {
    param,
    from = 'params',
    id,
    validate = () => true,
    inject = [],
    resolve,
    allows,
    notFound = 'Not Found',
    forbidden = 'Forbidden',
    noAccess = 'not-found',
  } = options;

  if ((param === undefined) === (id === undefined)) {
    throw new Error('createAccessGuard: give exactly one of `param` (a request parameter) and `id` (a fixed or computed id)');
  }

  const sources: readonly AccessGuardSource[] = typeof from === 'string' ? [from] : from;
  /** Names the id in metadata keys and errors */
  const label = param !== undefined ? `:${param}` : typeof id === 'string' ? id : 'the computed id';
  const requirementsKey = Symbol(`access-guard:${label}:requirements`);
  const accessKey = Symbol(`access-guard:${label}:access`);

  @Injectable()
  class AccessGuard implements CanActivate {
    static readonly access = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Access =>
        AccessGuard.accessOf(context.switchToHttp().getRequest<object>()) ?? AccessGuard.notGuarded(),
    );

    /** Reads the requirements `require()` sets; `Reflector` needs no dependencies */
    private static readonly reflector = new Reflector();

    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param dependencies The `inject` providers
     */
    constructor(...dependencies: unknown[]) {
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    static require(this: Type<CanActivate>, ...requirements: Requirement[]): MethodDecorator & ClassDecorator {
      return applyDecorators(SetMetadata(requirementsKey, requirements), UseGuards(this));
    }

    static requirementsOf(handler: Function, controller: Type): readonly Requirement[] {
      return AccessGuard.reflector.getAllAndOverride<Requirement[] | undefined>(requirementsKey, [handler, controller]) ?? [];
    }

    static accessOf(request: object): Access | undefined {
      return (request as Partial<Record<symbol, Access>>)[accessKey];
    }

    /**
     * The fixed or computed `id`, or else the parameter in the first source holding a string value
     */
    private static idOf(request: Request): unknown {
      return typeof id === 'function'
        ? id(request)
        : (id ??
            sources
              .map(source => request[source])
              .map(holder => (typeof holder === 'object' && holder !== null ? (holder as Record<string, unknown>)[param as string] : undefined))
              .find((value): value is string => typeof value === 'string'));
    }

    /** The answer when `resolve` finds no access */
    private static noAccess(): never {
      throw noAccess === 'forbidden' ? new ForbiddenException(forbidden) : new NotFoundException(notFound);
    }

    private static notGuarded(): never {
      throw new Error(`The access of ${label} is read on a route without its access guard; add \`.require()\` to the route or controller`);
    }

    canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();
      const value = AccessGuard.idOf(request);
      const required = AccessGuard.requirementsOf(context.getHandler(), context.getClass());

      return (
        typeof value === 'string' && validate(value)
          ? Promise.resolve(resolve(value, request, ...this.dependencies)).then(access => access ?? AccessGuard.noAccess())
          : Promise.reject(new NotFoundException(notFound))
      ).then(access => {
        if (!required.every(requirement => allows(access, requirement))) {
          throw new ForbiddenException(forbidden);
        }

        Object.assign(request, { [accessKey]: access });

        return true;
      });
    }
  }

  injectDependencies(AccessGuard, inject);

  return AccessGuard;
}
