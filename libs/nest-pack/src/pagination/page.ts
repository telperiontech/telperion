import type { PageQuery } from './page-query';

/**
 * #### Page
 *
 * Response of a paged list endpoint: the items of one page, the total count of matching items,
 * and the page and page size of the request. Create it with {@link Page.of}.
 *
 * * * *
 * Example:
 * ```typescript
 * const [items, total] = await this.users.findAndCount(PageQuery.skipTake(query));
 *
 * return Page.of(items, total, query); // { items, total, page: 2, pageSize: 25 }
 * ```
 * * * *
 */
export class Page<T> {
  /**
   * @param items The items of this page
   * @param total The count of all matching items, on every page
   * @param page The page, from 1
   * @param pageSize The items per page
   */
  constructor(
    readonly items: T[],
    readonly total: number,
    readonly page: number,
    readonly pageSize: number,
  ) {}

  /**
   * The page of `items` for a query
   *
   * @param items The items of this page
   * @param total The count of all matching items, on every page
   * @param query The query the page answers
   */
  static of<T>(items: T[], total: number, query: Pick<PageQuery, 'page' | 'pageSize'>): Page<T> {
    return new Page(items, total, query.page, query.pageSize);
  }
}
