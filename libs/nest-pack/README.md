# @telperion/nest-pack
NestJS utilities: access guards, validation helpers and pagination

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
| `@telperion/nest-pack/auth` | `createJwtAuthGuard` | `@nestjs/jwt` 11 or 12 (optional peer dependency) |
| `@telperion/nest-pack/validation` | `Trim` | `class-transformer` (optional peer dependency); usually with `class-validator` |
| `@telperion/nest-pack/pagination` | `PageQuery`, `Page` | `class-transformer` and `class-validator` (optional peer dependencies) |

The root entry point does not include `auth`, `validation` or `pagination`, so projects without `@nestjs/jwt`, class-transformer or class-validator are not affected.

## Auth

### Create JWT Auth Guard

Creates a guard that requires a valid JWT on every route, for use as the global `APP_GUARD`. Tokens are verified with the `JwtService` of `@nestjs/jwt`, so register `JwtModule` next to the guard.

```typescript
import { createJwtAuthGuard } from '@telperion/nest-pack/auth';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';

export const AuthGuard = createJwtAuthGuard<TokenPayload>();

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET })],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}

@Controller('huddles')
export class HuddlesController {
  @Get()
  list(@AuthGuard.user() user: TokenPayload) {}

  @Get('health')
  @AuthGuard.public() // no token needed; also works on a controller
  health() {}
}
```

| Request | Answer |
| --- | --- |
| route or controller with `@AuthGuard.public()` | passes, without verifying any token |
| no token, another scheme, invalid signature or claims | **401** `unauthorizedMessage` (`'Unauthorized'`) |
| expired token | **401** `expiredMessage` (`'TokenExpired'`), so clients can renew the token and retry |
| valid token | passes; the payload is on `request.user`, `@AuthGuard.user()` and `AuthGuard.userOf(request)` |

Markers are per guard: `AuthGuard.isPublic()` reads only the `public()` markers of `AuthGuard`.

**Options** (all optional):

- `extract(request)` — reads the token; default: `Authorization: Bearer <token>` (scheme case-insensitive)
- `verifyOptions` — options of `JwtService.verifyAsync`, e.g. `audience`, `issuer`
- `expiredMessage`, `unauthorizedMessage` — messages of the 401 answers
- `property` — the request property the payload is written to (default `'user'`, where Passport and most code expect it)

**Public routes in other guards and interceptors**: `AuthGuard.isPublic(context)` tells whether the route is marked with `@AuthGuard.public()` (a method's setting replaces its controller's), so throttling, auditing or user-resolving code can skip public routes without knowing the metadata key. Pass the injected `Reflector` as the second argument, or leave it out to use one of the guard's own.

```typescript
@Injectable()
export class CurrentUserInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    return AuthGuard.isPublic(context) ? next.handle() : this.users.resolve(context).pipe(switchMap(() => next.handle()));
  }
}
```

With `@telperion/ng-pack/http`, detect the expired answer in `ApiAuth.expired`: `error => error.status === 401 && error.error?.message === 'TokenExpired'`.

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

HTTP only: the guard reads `request.params`, or the body or query string (see below).

#### Reading the id from the body or query string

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

## Pagination

### Page Query
The query DTO of a paged list endpoint (`?page=2&pageSize=50&search=ada`), with class-validator and class-transformer decorators:

| Property | Rules | Default |
| --- | --- | --- |
| `page` | integer, at least 1 | `1` |
| `pageSize` | integer from 1 to 100 | `25` |
| `search` | optional string, at most 200 characters | |

Query values arrive as strings; `@Type(() => Number)` converts them, so use it with `ValidationPipe({ transform: true })`. Missing values keep their defaults.

Two static helpers go with it:
- `PageQuery.skipTake(query)`: `{ skip, take }` for the page, as TypeORM's and Prisma's options
- `PageQuery.likePattern(search)`: a `LIKE`/`ILIKE` pattern that contains the search text literally: `\`, `%` and `_` are escaped with `\`, and the text is wrapped in `%`

### Page
The response of a paged list endpoint: `{ items, total, page, pageSize }`. `Page.of(items, total, query)` creates it.

```typescript
import { Page, PageQuery } from '@telperion/nest-pack/pagination';

@Controller('users')
export class UsersController {
  @Get()
  async list(@Query() query: PageQuery): Promise<Page<User>> {
    const [items, total] = await this.users.findAndCount({
      where: query.search ? { name: ILike(PageQuery.likePattern(query.search)) } : {},
      order: { name: 'ASC' },
      ...PageQuery.skipTake(query),
    });

    return Page.of(items, total, query);
  }
}
```

Extend `PageQuery` to add filters, or to redeclare a property with other limits:

```typescript
export class UserPageQuery extends PageQuery {
  @IsOptional()
  @IsIn(['active', 'invited'])
  status?: 'active' | 'invited';
}
```

#### Swagger

The package does not depend on `@nestjs/swagger`, so the properties carry no `@ApiProperty` decorators. Either:
- turn on the [Swagger CLI plugin](https://docs.nestjs.com/openapi/cli-plugin) for your DTOs; it reads the types and class-validator decorators, including those of `PageQuery` when your query class extends it (the plugin only annotates files matching its `dtoFileNameSuffix`, so extend it in such a file), or
- extend `PageQuery` and redeclare the properties with `@ApiPropertyOptional(...)` next to their validators.

For the response, declare a subclass per item type (e.g. `class UserPage extends Page<UserDto>` with `@ApiProperty({ type: [UserDto] }) declare readonly items: UserDto[]`) and use it in `@ApiOkResponse({ type: UserPage })`.

## License

[MIT](./LICENSE)
