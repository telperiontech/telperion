/**
 * A page of a paged list endpoint, as JSON: the client side of `Page` of `@telperion/nest-pack/pagination`
 * (`Page.of(items, total, query)`). The items of one page, the count of all matching items, and the page
 * and page size the server answered.
 *
 * ng-pack does not import nest-pack, whose classes bring NestJS and class-validator into the browser:
 * this interface is the shape those classes serialize to.
 */
export interface Page<T> {
  /** The items of this page */
  readonly items: T[];

  /** The count of all matching items, on every page */
  readonly total: number;

  /** The page, from 1 */
  readonly page: number;

  /** The items per page */
  readonly pageSize: number;
}

/**
 * The query of a paged list endpoint (`?page=2&pageSize=50&search=ada`): the client side of `PageQuery`
 * of `@telperion/nest-pack/pagination`, which defaults `page` to 1 and `pageSize` to 25 (at most 100), and
 * takes a `search` of at most 200 characters.
 */
export interface PageQuery {
  /** The page, from 1 */
  readonly page: number;

  /** The items per page */
  readonly pageSize: number;

  /** Free-text search; left out when empty */
  readonly search?: string;
}
