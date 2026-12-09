/**
 * `async_hooks` on fetch runtimes without Node built-ins: no async context, so a resource runs its function as it
 * is. See {@link FetchBundling}.
 */
export class AsyncResource {
  constructor(readonly type: string) {}

  runInAsyncScope<Result>(fn: (...args: unknown[]) => Result, thisArg?: unknown, ...args: unknown[]): Result {
    return fn.apply(thisArg, args);
  }
}
