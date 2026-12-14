import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/**
 * #### Page Query
 *
 * Query DTO of a paged list endpoint: `?page=2&pageSize=50&search=ada`.
 * Query values arrive as strings and are converted to numbers (`@Type(() => Number)`), so use it with
 * `ValidationPipe({ transform: true })`; missing values keep their defaults.
 *
 * - `page`: integer, at least 1, default 1
 * - `pageSize`: integer from 1 to 100, default 25
 * - `search`: optional free text, at most 200 characters
 *
 * Extend it to add filters or to redeclare a property with other limits or Swagger metadata.
 * `PagedQuery` of `@telperion/ng-pack/pagination` is its Angular client: it sends the page, the search and
 * the filters of one form, leaves an empty filter out (declare filters `@IsOptional()`) and sends every value
 * as a string.
 * Requires `class-transformer` and `class-validator` in your project.
 *
 * * * *
 * Example:
 * ```typescript
 * import { Page, PageQuery } from '@telperion/nest-pack/pagination';
 *
 * @Get()
 * async list(@Query() query: PageQuery): Promise<Page<User>> {
 *   const [items, total] = await this.users.findAndCount({
 *     where: query.search ? { name: ILike(PageQuery.likePattern(query.search)) } : {},
 *     ...PageQuery.skipTake(query),
 *   });
 *
 *   return Page.of(items, total, query);
 * }
 * ```
 * * * *
 */
export class PageQuery {
  /**
   * The page, from 1
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  /**
   * The items per page, from 1 to 100
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 25;

  /**
   * Free-text search, at most 200 characters
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  /**
   * The rows to skip and to take for a page, as TypeORM's and Prisma's `skip` and `take` options
   *
   * @param query The page and page size
   */
  static skipTake(query: Pick<PageQuery, 'page' | 'pageSize'>): { skip: number; take: number } {
    return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
  }

  /**
   * A `LIKE`/`ILIKE` pattern matching values that contain the search text literally:
   * `\`, `%` and `_` are escaped with `\` (the default escape character of PostgreSQL and MySQL), and the text is wrapped in `%`
   *
   * @param search The search text
   */
  static likePattern(search: string): string {
    return `%${search.replace(/[\\%_]/g, character => `\\${character}`)}%`;
  }
}
