import type { HttpClient } from '@angular/common/http';
import type { Signal } from '@angular/core';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import type { Fetcher, FetcherError } from '@telperion/ng-pack/utils';
import type { TryCatchResult } from '@telperion/js-utils/promise/try-catch';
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
 * Options of {@link actionSignal} shared by both request forms
 */
export interface ActionSignalBaseOptions<Input> {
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
   */
  messages?: Readonly<Partial<Record<number, string>>>;
}

/**
 * The request as an `Observable` or a `Promise`: an error or a rejection fails the run. The last
 * value is the result (`undefined` when it completes without one).
 */
export interface ActionSignalRequestOptions<Input, Result> extends ActionSignalBaseOptions<Input> {
  /**
   * Sends the request of one run
   *
   * @param input The input of the run
   * @param http Angular's `HttpClient`
   */
  request: (input: Input, http: HttpClient) => ObservableInput<Result>;
  fetch?: never;
}

/**
 * The request through a `constructFetcher()` fetcher: an `[error, value]` tuple whose error fails the run
 */
export interface ActionSignalFetchOptions<Input, Result, E = FetcherError> extends ActionSignalBaseOptions<Input> {
  /**
   * Sends the request of one run
   *
   * @param input The input of the run
   * @param fetcher A fetcher made once for the action, in its injection context
   */
  fetch: (input: Input, fetcher: Fetcher<E>) => Promise<TryCatchResult<Result, E>>;
  request?: never;
}

/**
 * Options of {@link actionSignal}: either `request` or `fetch`
 */
export type ActionSignalOptions<Input, Result, E = FetcherError> =
  | ActionSignalRequestOptions<Input, Result>
  | ActionSignalFetchOptions<Input, Result, E>;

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
 * A mutation (POST, PATCH, DELETE, …) as signals: call the signal for the last successful result.
 *
 * - `run(input)` — starts a run (subject to `strategy`); safe to pass around, it does not use `this`
 * - `reset()` — forgets the last result and error (runs in flight go on)
 * - `pending` — whether a run is in flight
 * - `inputs` — the inputs of the runs in flight, e.g. to show which row is busy
 * - `error` — the error of the last run, `null` once a new run starts or after a success
 * - `message` — `error` as a message for the user (the `messages` option's text for its status,
 *   else `describeHttpError`), or `null`
 * - `result` — how the last run ended, or `null`
 * - `succeeded` — emits the result of each successful run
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
  readonly succeeded: Observable<Result>;
  readonly settled: Observable<ActionResult<Input, Result>>;
};
