import { match, type MatchFunction } from 'path-to-regexp';

import { FetchReply } from './fetch-reply';
import type { FetchRequest } from './fetch-request';
import { FetchRequests } from './fetch-requests';

/** An Express-style handler, as Nest registers routes and middleware */
export type FetchHandler = (request: FetchRequest, reply: FetchReply, next: (error?: unknown) => void) => unknown;

/** An Express-style error handler, as Nest registers its exception layer */
export type FetchErrorHandler = (error: unknown, request: FetchRequest, reply: FetchReply, next: () => void) => unknown;

type FetchParams = FetchRequest['params'];

interface FetchRoute {
  /** The upper-case method, `*` for every method */
  method: string;
  match: MatchFunction<FetchParams>;
  handler: FetchHandler;
}

/**
 * The `instance` of a {@link FetchHttpAdapter}: an Express-like router. Nest registers routes through its verb
 * methods (`get(path, handler)`, …, `all`) and middleware through `use`; paths are Nest's own syntax (path-to-regexp
 * 8, as Express 5), matched in registration order. Internal to `fetch`.
 */
export class FetchRouter {
  /** The verbs Nest registers routes with, besides `all` */
  private static readonly verbs = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'SEARCH', 'QUERY', 'PROPFIND', 'PROPPATCH', 'MKCOL', 'COPY', 'MOVE', 'LOCK', 'UNLOCK'];

  /** Route methods a request runs besides its own and `*`: `HEAD` runs `GET` routes, as in Express */
  private static readonly alsoRuns: Partial<Record<string, string[]>> = { HEAD: ['GET'] };

  readonly #routes: FetchRoute[] = [];

  /** Answers requests no route answered; Nest replaces it with its 404 */
  notFound: FetchHandler = (_request, reply) => ((reply.status = 404), reply.send(null));

  /** Answers errors passed to `next`; Nest replaces it with its exception layer */
  error: FetchErrorHandler = (_error, _request, reply) => ((reply.status = 500), reply.send(null));

  constructor() {
    Object.assign(
      this,
      Object.fromEntries(FetchRouter.verbs.map(method => [method.toLowerCase(), this.#registrar(method, true)])),
      { all: this.#registrar('*', true), use: this.#registrar('*', false) },
    );
  }

  /**
   * Adds a route
   *
   * @param method The upper-case method, `*` for every method
   * @param path The path, in Nest's syntax
   * @param handler The handler
   * @param exact Whether the path must match whole (a route), or a prefix is enough (middleware, as Express' `use`)
   */
  register(method: string, path: string, handler: FetchHandler, exact: boolean): void {
    this.#routes.push({ method, match: match<FetchParams>(exact ? path : path.replace(/\/$/, ''), { end: exact }), handler });
  }

  /** Answers `request` with the routes that match it, in order, and the not-found handler last */
  handle(request: Request): Promise<Response> {
    const reply = new FetchReply();

    return FetchRequests.read(request).then(fetchRequest => {
      this.#chain(fetchRequest, reply)();

      return reply.response;
    });
  }

  /** `(handler)` and `(path, handler)`, as Nest calls the verbs and `use` */
  #registrar(method: string, exact: boolean) {
    return (...args: [FetchHandler] | [string, FetchHandler]): void => {
      const [path, handler] = args.length === 1 ? ['', args[0]] : args;

      this.register(method, path, handler, exact);
    };
  }

  /** The handlers of the routes that match, as an Express `next` chain ending in the not-found handler */
  #chain(request: FetchRequest, reply: FetchReply): (error?: unknown) => unknown {
    const methods = [request.method, '*', ...(FetchRouter.alsoRuns[request.method] ?? [])];
    const steps = [
      ...this.#routes
        .filter(({ method }) => methods.includes(method))
        .flatMap(({ match, handler }) => [match(request.path)].flatMap(found => (found ? [{ params: found.params, handler }] : []))),
      { params: {}, handler: this.notFound },
    ];
    const step =
      (index: number) =>
      (error?: unknown): unknown =>
        error === undefined
          ? steps[index]?.handler(Object.assign(request, { params: steps[index].params }), reply, step(index + 1))
          : this.error(error, request, reply, step(index + 1));

    return step(0);
  }
}
