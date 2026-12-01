import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  type InjectionToken,
  NotFoundException,
  SetMetadata,
  type Type,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import type { AccessGuardOptions, AccessGuardRequest, AccessGuardSource, AccessGuardType, InjectedDependencies } from './access-guard-options';

/**
 * #### Create Access Guard
 *
 * Creates a guard for routes about one entity, e.g. a project in `/projects/:projectId/...`.
 * The guard resolves the caller's access to the entity in a route parameter (or a body field or query parameter, see `from`)
 * and checks the route's requirements:
 *
 * - missing or malformed parameter (see `validate`), or no access (`resolve` gives `null`/`undefined`): **404**,
 *   so callers can't probe which ids exist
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
 * @param options Which parameter to read, how to resolve the access, and how to check a requirement
 * @returns An injectable guard class with `require()`, `access()` and `accessOf()`
 */
export function createAccessGuard<
  Access,
  Requirement,
  Request extends AccessGuardRequest = AccessGuardRequest,
  const Tokens extends readonly InjectionToken[] = [],
>(options: AccessGuardOptions<Access, Requirement, Request, Tokens>): AccessGuardType<Access, Requirement> {
  const { param, from = 'params', validate = () => true, inject = [], resolve, allows, notFound = 'Not Found', forbidden = 'Forbidden' } = options;
  const sources: readonly AccessGuardSource[] = typeof from === 'string' ? [from] : from;
  const requirementsKey = Symbol(`access-guard:${param}:requirements`);
  const accessKey = Symbol(`access-guard:${param}:access`);

  @Injectable()
  class AccessGuard implements CanActivate {
    static readonly access = createParamDecorator(
      (_data: unknown, context: ExecutionContext): Access =>
        AccessGuard.accessOf(context.switchToHttp().getRequest<object>()) ?? AccessGuard.notGuarded(),
    );

    private readonly reflector: Reflector;
    private readonly dependencies: InjectedDependencies<Tokens>;

    /**
     * @param injected The `Reflector`, then the `inject` providers
     */
    constructor(...injected: [Reflector, ...unknown[]]) {
      const [reflector, ...dependencies] = injected;

      this.reflector = reflector;
      this.dependencies = dependencies as InjectedDependencies<Tokens>;
    }

    static require(this: Type<CanActivate>, ...requirements: Requirement[]): MethodDecorator & ClassDecorator {
      return applyDecorators(SetMetadata(requirementsKey, requirements), UseGuards(this));
    }

    static accessOf(request: object): Access | undefined {
      return (request as Partial<Record<symbol, Access>>)[accessKey];
    }

    /**
     * The parameter in the first source holding a string value
     */
    private static idOf(request: AccessGuardRequest): string | undefined {
      return sources
        .map(source => request[source])
        .map(holder => (typeof holder === 'object' && holder !== null ? (holder as Record<string, unknown>)[param] : undefined))
        .find((value): value is string => typeof value === 'string');
    }

    private static notGuarded(): never {
      throw new Error(`The access of :${param} is read on a route without its access guard; add \`.require()\` to the route or controller`);
    }

    canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest<Request>();
      const value = AccessGuard.idOf(request);
      const required = this.reflector.getAllAndOverride<Requirement[] | undefined>(requirementsKey, [context.getHandler(), context.getClass()]) ?? [];

      return Promise.resolve(typeof value === 'string' && validate(value) ? resolve(value, request, ...this.dependencies) : null).then(access => {
        if (access === null || access === undefined) {
          throw new NotFoundException(notFound);
        }

        if (!required.every(requirement => allows(access, requirement))) {
          throw new ForbiddenException(forbidden);
        }

        Object.assign(request, { [accessKey]: access });

        return true;
      });
    }
  }

  [Reflector, ...inject].forEach((token, index) => Inject(token)(AccessGuard, undefined, index));

  return AccessGuard;
}
