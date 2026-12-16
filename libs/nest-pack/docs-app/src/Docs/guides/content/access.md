## Guarding routes about one entity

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

## Reading the id from the body or query string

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

## A fixed or computed id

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

## 403 instead of 404

The 404 for "no access" hides which ids exist. When the entities are public anyway (e.g. group slugs), `noAccess: 'forbidden'` answers **403** `forbidden` when `resolve` finds no access. A missing or malformed id still answers 404.

```typescript
export const GroupAccessGuard = createAccessGuard({
  param: 'slug',
  noAccess: 'forbidden', // default 'not-found'
  // ...
});
```

## Listing routes with their requirements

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

## Example: two guards, a few lines each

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

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a real Nest app on [`NestFetch`](/nest-pack/fetch/nest-fetch): a global JWT guard tells who the caller is, then the access guard resolves their role in the project `apollo` and checks the route's permission. The frame signs a token for each caller; each row shows what Nest answered.

<!-- demo: access -->
