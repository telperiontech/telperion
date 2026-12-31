## Trimmed strings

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

## A value or null

Marks a property that may be `null` but has to be sent. Its other validators run on everything except `null`, so a missing value still fails them; `@IsOptional()` lets both through.

```typescript
import { Nullable } from '@telperion/nest-pack/validation';
import { IsUUID } from 'class-validator';

export class MoveTaskDto {
  // null: no assignee. Leaving it out is an error
  @Nullable()
  @IsUUID()
  assigneeId!: string | null;
}
```

With `PartialType(MoveTaskDto, { skipNullProperties: false })` the field may be left out as well, and `null` stays allowed only where `@Nullable()` says so.

## The page query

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

## The page

The response of a paged list endpoint: `{ items, total, page, pageSize }`. `Page.of(items, total, query)` creates it. On the Angular side, [`PagedQuery`](/ng-pack/pagination/paged-query) of `@telperion/ng-pack/pagination` sends these query parameters and reads this response.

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

### Swagger

The package does not depend on `@nestjs/swagger`, so the properties carry no `@ApiProperty` decorators. Either:
- turn on the [Swagger CLI plugin](https://docs.nestjs.com/openapi/cli-plugin) for your DTOs; it reads the types and class-validator decorators, including those of `PageQuery` when your query class extends it (the plugin only annotates files matching its `dtoFileNameSuffix`, so extend it in such a file), or
- extend `PageQuery` and redeclare the properties with `@ApiPropertyOptional(...)` next to their validators.

For the response, declare a subclass per item type (e.g. `class UserPage extends Page<UserDto>` with `@ApiProperty({ type: [UserDto] }) declare readonly items: UserDto[]`) and use it in `@ApiOkResponse({ type: UserPage })`.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a real Nest app on [`NestFetch`](/nest-pack/fetch/nest-fetch), with `ValidationPipe({ transform: true })` for every route: a `POST` with the trimmed DTO above, and a paged list with `PageQuery` and `Page`. Each row shows what Nest answered.

<!-- demo: dtos -->
