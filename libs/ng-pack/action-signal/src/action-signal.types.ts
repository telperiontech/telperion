import type { HttpClient } from '@angular/common/http';
import type { Signal } from '@angular/core';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import type { ErrorCodeMessages, Fetcher, FetcherError } from '@telperion/ng-pack/utils';
import type { Observable, ObservableInput } from 'rxjs';

/**
 * How an {@link ActionSignal} handles a run that arrives while another one is in flight
 *
 * - `exhaust` (default): ignores it, like a button that can't be pressed twice (`exhaustMap`)
 * - `concat`: queues it and starts it once the earlier runs settled (`concatMap`)
 * - `merge`: starts it at once, next to the others (`mergeMap`)
 * - `switch`: cancels the running one and starts the new one (`switchMap`)
 */
export type ActionStrategy = 'exhaust' | 'concat' | 'merge' | 'switch';

/**
 * What a request may use, each resolved when the request reads it: a request that reads neither
 * (`getUserMedia`, a messenger request, IndexedDB, …) needs no `HttpClient`. When a read fails
 * (no `provideHttpClient()`), the run fails with the injector's error, in `error` and `message`.
 *
 * @template E Error type of the fetcher's results
 */
export interface ActionContext<E = FetcherError> {
  /**
   * Angular's `HttpClient`: an `Observable` whose error fails the run when it is returned
   */
  readonly http: HttpClient;

  /**
   * A `constructFetcher()` fetcher without retries (a mutation is never sent twice; call
   * `withRetry()` for retries). Its calls resolve with `[error, value]` tuples, which suits several
   * calls in a row: throw the errors that should fail the run and return the value. Returning the
   * tuple itself does not compile, so a failed call can't pass as a success.
   */
  readonly fetcher: Fetcher<E>;
}

/**
 * Options of {@link actionSignal}
 *
 * @template E Error type of the context's fetcher results
 */
export interface ActionSignalOptions<Input, Result, E = FetcherError> {
  /**
   * Sends the request of one run (or does other work a user triggers): an `Observable` or a
   * `Promise` whose error or rejection fails the run. The last value is the result (`undefined`
   * when it completes without one).
   *
   * @param input The input of the run
   * @param context `http` and `fetcher`, resolved when read
   */
  request: (input: Input, context: ActionContext<E>) => ObservableInput<Result>;

  /**
   * What happens to a run while another one is in flight
   *
   * @default 'exhaust'
   */
  strategy?: ActionStrategy;

  /**
   * Fetchers reloaded (in parallel) after each successful run. The action stays pending until they
   * have their new values, so the page never shows the old list next to a finished action.
   * A failed reload does not fail the action: its fetcher reports the error.
   */
  reloads?: readonly FetcherSignal<unknown>[];

  /**
   * Inputs that run the action, next to `run()`: e.g. a `Subject` the template feeds
   */
  runs?: Observable<Input>;

  /**
   * Messages by HTTP status for `message`, in place of what `describeHttpError` reads from the
   * response: e.g. `{ 404: 'This board was deleted', 409: 'The name is taken' }`. A status without
   * an entry (and an error that is not an `HttpErrorResponse`) keeps `describeHttpError`'s message.
   * Merged entry by entry over the `statuses` of `provideHttpErrorMessages`.
   */
  messages?: Readonly<Partial<Record<number, string>>>;

  /**
   * Messages by the `code` of the response body for `message`, before `messages`: e.g.
   * `{ LAST_OWNER: 'Keep one owner', MEMBERS_LIMIT: ({ limit }) => 'Up to ' + limit + ' members' }`.
   * A code without an entry keeps the `messages` entry of its status, else `describeHttpError`'s message.
   * Merged entry by entry over the `codes` of `provideHttpErrorMessages`.
   */
  codes?: ErrorCodeMessages;

  /**
   * The `message` when the request never got an answer (status `0`: offline, CORS, DNS), as
   * `describeHttpError`'s `offline` option
   *
   * @default the `offline` of `provideHttpErrorMessages`, else 'Cannot reach the server'
   */
  offline?: string;

  /**
   * The `message` of every error that `codes`, `messages` and `offline` don't word, in place of the
   * server's text (and of the description of an error that is not an `HttpErrorResponse`), as
   * `describeHttpError`'s `fallback` option: e.g. `'Something went wrong. Please try again.'`
   *
   * @default the `fallback` of `provideHttpErrorMessages`, else `describeHttpError`'s message
   */
  fallback?: string;
}

/**
 * Whether a result is a fetcher's `[error, value]` tuple: a union with a `[null, value]` member and
 * an `[error, null]` member. A plain tuple such as `[string | null, number | null]` is not one.
 */
type IsTryCatchResult<Result> = [Extract<Result, readonly [null, unknown]>] extends [never]
  ? false
  : [Extract<Result, readonly [NonNullable<unknown>, null]>] extends [never]
    ? false
    : true;

/**
 * Rejects a `request` that returns a fetcher's tuple: a failed call would resolve, and pass as a success
 */
export type RejectTryCatchResult<Result> = IsTryCatchResult<Result> extends true
  ? { request: 'Unwrap the fetcher tuple: throw its error and return its value' }
  : unknown;

/**
 * A successful run: its input and its result
 */
export interface ActionSuccess<Input, Result> {
  readonly input: Input;
  readonly value: Result;
  readonly error?: never;
}

/**
 * A failed run: its input and its error
 */
export interface ActionFailure<Input> {
  readonly input: Input;
  readonly error: unknown;
  readonly value?: never;
}

/**
 * How a run ended. Every run gives a new object, so it can be the `source` of a `linkedSignal`
 * that resets after each run (e.g. closing a confirmation dialog).
 */
export type ActionResult<Input, Result> = ActionSuccess<Input, Result> | ActionFailure<Input>;

/**
 * A mutation (POST, PATCH, DELETE, …) or other work a user triggers, as signals: call the signal for the last successful result.
 *
 * - `run(input)` — starts a run (subject to `strategy`); safe to pass around, it does not use `this`
 * - `reset()` — forgets the last result and error (runs in flight go on)
 * - `pending` — whether a run is in flight
 * - `inputs` — the inputs of the runs in flight, e.g. to show which row is busy
 * - `error` — the error of the last run, `null` once a new run starts or after a success
 * - `message` — `error` as a message for the user (the `codes` option's text for its body's code,
 *   else the `messages` option's text for its status, else `describeHttpError`), or `null`
 * - `result` — how the last run ended, or `null`
 * - `started` — emits the input of each run as it starts, before its request is sent
 * - `succeeded` — emits the result of each successful run
 * - `failed` — emits the error of each failed run, e.g. for `[tngResetOn]`; its input is in `settled`
 * - `settled` — emits how each run ended
 */
export type ActionSignal<Input, Result> = Signal<Result | undefined> & {
  run(input: Input): void;
  reset(): void;
  readonly pending: Signal<boolean>;
  readonly inputs: Signal<readonly Input[]>;
  readonly error: Signal<unknown>;
  readonly message: Signal<string | null>;
  readonly result: Signal<ActionResult<Input, Result> | null>;
  readonly started: Observable<Input>;
  readonly succeeded: Observable<Result>;
  readonly failed: Observable<unknown>;
  readonly settled: Observable<ActionResult<Input, Result>>;
};

/**
 * The input type of an {@link ActionSignal}; of a union of actions, the union of their inputs
 */
export type ActionInput<A> = A extends ActionSignal<infer Input, unknown> ? Input : never;

/**
 * The result type of an {@link ActionSignal}; of a union of actions, the union of their results
 */
export type ActionValue<A> = A extends ActionSignal<unknown, infer Result> ? Result : never;
