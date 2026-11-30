# @telperion/nest-pack
NestJS utilities: access guards and validation helpers

[![npm](https://img.shields.io/npm/v/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![npm](https://img.shields.io/npm/dm/@telperion/nest-pack.svg)](https://www.npmjs.com/package/@telperion/nest-pack)
[![codecov](https://codecov.io/gh/telperiontech/telperion/graph/badge.svg?token=dz46LY3onk&flag=nest-pack)](https://app.codecov.io/gh/telperiontech/telperion/tree/main?flags%5B0%5D=nest-pack)
[![npm](https://img.shields.io/npm/l/@telperion/nest-pack.svg)](https://github.com/telperiontech/telperion/blob/main/LICENSE)

The NestJS counterpart of [`@telperion/ng-pack`](../ng-pack).

## Installation
* npm: `npm install @telperion/nest-pack --save`
* yarn: `yarn add @telperion/nest-pack`
* pnpm: `pnpm i -S @telperion/nest-pack`

Requires `@nestjs/common` and `@nestjs/core` (11 or 12).

## Entry points

| Import path | Contents | Extra requirements |
| --- | --- | --- |
| `@telperion/nest-pack` | `createAccessGuard` | |
| `@telperion/nest-pack/access` | `createAccessGuard` | |
| `@telperion/nest-pack/validation` | `Trim` | `class-transformer` (optional peer dependency); usually with `class-validator` |

The root entry point does not include `validation`, so projects without class-transformer are not affected.

## Access

### Create Access Guard
Creates a guard for routes about one entity, e.g. a project in `/projects/:projectId/...`. The guard resolves the caller's access to the entity in a route parameter, then checks the route's requirements:

- malformed parameter (`validate`), or no access (`resolve` gives `null` or `undefined`): **404**, so callers can't probe which ids exist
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

Types are inferred: `require` accepts only the `allows` requirement type, and the `inject` providers arrive typed in `resolve` (string and symbol tokens arrive as `unknown`; annotate those parameters).

Nest creates the guard in the module of the controller using it, so its `inject` providers must be available there. To give the guard its own class name, extend it:

```typescript
@Injectable()
export class ProjectAccessGuard extends createAccessGuard({ /* ... */ }) {}
```

HTTP only: the guard reads `request.params`.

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

## License

[MIT](./LICENSE)
