/**
 * The request object a {@link FetchHttpAdapter} gives Nest: the fields Express gives routes, pipes, guards and
 * middleware (`method`, `url`, `headers`, `query`, `params`, `body`, …), read once from a web `Request`. The web
 * request itself is `raw`.
 */
export interface FetchRequest {
  /** The web request it was read from */
  readonly raw: Request;

  /** The upper-case method, e.g. `GET` */
  readonly method: string;

  /** Path and query string, as Express' `req.url`, e.g. `/items/42?full=1` */
  readonly url: string;

  /** The path without the query string */
  readonly path: string;

  readonly hostname: string;

  /** The headers, with lower-case names */
  readonly headers: Record<string, string>;

  /** The query string, as Express' simple parser reads it: a repeated name gives an array */
  readonly query: Record<string, string | string[]>;

  /** The route's parameters, written before each handler; a wildcard (`*path`) gives the segments as an array */
  params: Record<string, string | string[] | undefined>;

  /** JSON and URL-encoded bodies parsed, any other body as text, `undefined` without a body */
  readonly body: unknown;
}
