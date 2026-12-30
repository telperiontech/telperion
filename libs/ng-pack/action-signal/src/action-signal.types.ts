import type { HttpClient } from '@angular/common/http';
import type { Signal } from '@angular/core';
import type { ActionContext as WorkContext, ActionResult, ActionStrategy } from '@telperion/app-kit/action';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import type { ErrorMessageOptions, Fetcher, FetcherError } from '@telperion/ng-pack/utils';
import type { Observable, ObservableInput } from 'rxjs';

export type {
  ActionFailure,
  ActionInput,
  ActionResult,
  ActionStrategy,
  ActionSuccess,
  ActionValue,
} from '@telperion/app-kit/action';

/**
 * What a request may use. `http` and `fetcher` are resolved when the request reads them: a request that reads neither
 * (`getUserMedia`, a messenger request, IndexedDB, …) needs no `HttpClient`. When a read fails
 * (no `provideHttpClient()`), the run fails with the injector's error, in `error` and `message`.
 *
 * @template E Error type of the fetcher's results
 */
export interface ActionContext<E = FetcherError> extends WorkContext {
  /**
   * Aborted when the run is cancelled during its request: a newer run takes its place (`switch`) or
   * the injector is destroyed. An `Observable` is unsubscribed anyway; pass it to work that returns
   * a `Promise` (`fetch`, …), or call `signal.throwIfAborted()` between the calls of a request.
   */
  readonly signal: AbortSignal;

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
export interface ActionSignalOptions<Input, Result, E = FetcherError> extends ErrorMessageOptions {
  /**
   * Sends the request of one run (or does other work a user triggers): an `Observable` or a
   * `Promise` whose error or rejection fails the run. The last value is the result (`undefined`
   * when it completes without one).
   *
   * @param input The input of the run
   * @param context `http` and `fetcher`, resolved when read, and the `signal` of the run
   */
  request: (input: Input, context: ActionContext<E>) => ObservableInput<Result>;

  /**
   * What happens to a run while another one is in flight: it is ignored (`exhaust`), waits for its
   * turn (`concat`), runs next to it (`merge`) or replaces it (`switch`); with `trailing` only the
   * newest waiting run is kept. `join` shares the run in flight, which looks like `exhaust` here.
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
   * Inputs that run the action, next to `run()`: e.g. a `Subject` the template feeds. Its
   * error is reported as uncaught; `run()` goes on working.
   */
  runs?: Observable<Input>;

  /**
   * The rules that word the errors this action knows, for `message` and `describe`, asked in order:
   * `httpErrors({ 409: 'The name is taken.' })` for a request, `errorOf` and `errorNamed` for other work, or any
   * function that answers `null` for an error it does not know. The rules of `provideErrorMessages` come after them.
   */
  errors?: ErrorMessageOptions['errors'];

  /**
   * What `message` says about an error that neither these `errors` nor the app's know, in place of the server's text or
   * the error's own message
   *
   * @default the `fallback` of `provideErrorMessages`, else the error's own message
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
 * A mutation (POST, PATCH, DELETE, …) or other work a user triggers, as signals: call the signal for the last successful result.
 *
 * - `run(input)` — starts a run (subject to `strategy`); safe to pass around, it does not use `this`
 * - `reset()` — forgets the last result and error (runs in flight go on)
 * - `pending` — whether a run is in flight
 * - `inputs` — the inputs of the runs in flight, e.g. to show which row is busy
 * - `error` — the error of the last run, `null` once a new run starts or after a success
 * - `message` — `error` as a sentence for the user, or `null`: by the action's `errors`, the app's
 *   (`provideErrorMessages`), the `fallback` of either, else the error's own message
 * - `describe(error)` — an error of this action in the words `message` has for it, e.g. for a `failed` or `settled` one
 * - `result` — how the last run ended, or `null`; a new object for every run, so it can be the `source`
 *   of a `linkedSignal` that resets after each run, also a failed one (for a dialog that closes after a
 *   success, see `dialogSignal` of `@telperion/ng-pack/dialog`)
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
  describe(error: unknown): string;
  readonly result: Signal<ActionResult<Input, Result> | null>;
  readonly started: Observable<Input>;
  readonly succeeded: Observable<Result>;
  readonly failed: Observable<unknown>;
  readonly settled: Observable<ActionResult<Input, Result>>;
};
