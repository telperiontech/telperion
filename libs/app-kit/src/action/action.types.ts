import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { Observable } from 'rxjs';

/**
 * What happens to a call that arrives while a run is going on (of the same key, with `by`)
 *
 * - `exhaust` (default): it is ignored, like a button that can't be pressed twice
 * - `switch`: it replaces the run, whose work is cancelled
 * - `concat`: it waits for its turn
 * - `merge`: it runs next to the others
 * - `join`: it shares the run and its answer
 * - `trailing`: it waits, but only the newest waiting call is kept: once the run ends, it runs
 */
export type ActionStrategy = 'exhaust' | 'switch' | 'concat' | 'merge' | 'join' | 'trailing';

/**
 * What the work of a run gets next to its input
 */
export interface ActionContext {
  /**
   * Aborted when the run is cancelled or replaced while its work is going on. Work that returns an
   * Observable is unsubscribed as well.
   */
  readonly signal: AbortSignal;
}

/**
 * The work of an action: does one run. A rejection, an Observable error or a synchronous throw fails
 * the run. The last value of an Observable is the result (`undefined` when it completes without one).
 */
export type ActionWork<Input, Result> = (input: Input, context: ActionContext) => Promise<Result> | Observable<Result>;

/**
 * Options of `action`
 */
export interface ActionOptions<Input, Result> {
  /**
   * What happens to a call that arrives while a run is going on
   *
   * @default 'exhaust'
   */
  strategy?: ActionStrategy;

  /**
   * The key the strategy works per, e.g. the id of a record: runs with different keys do not affect
   * each other. Compared as the keys of a `Map`. Nothing is kept for a key once its runs ended.
   *
   * @default one key for every input
   */
  by?: (input: Input) => unknown;

  /**
   * Work awaited after each success, before the run settles: e.g. reloading the list the run changed,
   * so that nobody sees the old list next to a finished action. A Promise is awaited until it resolves,
   * an Observable until it completes.
   *
   * Its failure does not fail the run and is not reported: the run's work is done. Handle it inside.
   * `cancel()` and `dispose()` do not stop it, only a run that replaces this one (`switch`) does.
   */
  after?: (value: Result, input: Input) => MaybeAsync<unknown>;

  /**
   * Inputs that run the action, next to `run()`: a timer, a form's submits, the changes of a filter.
   * Followed from the start until it ends or `dispose()`.
   */
  runs?: Observable<Input>;
}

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
 * How a run ended. Every run gives a new object.
 */
export type ActionResult<Input, Result> = ActionSuccess<Input, Result> | ActionFailure<Input>;

/**
 * The state of an action: one per action, also with `by`
 */
export interface ActionState<Input, Result> {
  /** Whether a run is going on */
  readonly pending: boolean;
  /** The inputs of the runs going on, e.g. to show which row is busy. Waiting calls are not in it. */
  readonly inputs: readonly Input[];
  /** The result of the last successful run; stays during later runs and when they fail */
  readonly value: Result | undefined;
  /** The error of the last run; `null` after a success and once a new run starts */
  readonly error: unknown;
  /** How the last run ended, or `null` */
  readonly result: ActionResult<Input, Result> | null;
}

/**
 * Work that can be started from several places, has one rule for overlapping starts, and whose state
 * anyone can follow. Its methods work when passed around detached.
 */
export interface Action<Input, Result> {
  /**
   * Starts a run, subject to the `strategy`, and leaves its outcome to the state: it returns nothing
   * and a failure never becomes an unhandled rejection.
   */
  run(input: Input): void;

  /**
   * Starts a run, subject to the `strategy`, and gives its answer.
   *
   * @returns Resolves with the result once the run settled (after `after`). Rejects with the work's
   * error when it fails, and with `ActionDropped` when the call is ignored, cancelled, replaced or
   * made after `dispose()`.
   */
  call(input: Input): Promise<Result>;

  /**
   * Cancels the work going on and drops the waiting calls. A run whose work already succeeded still
   * does its `after` work and settles. The action can run again.
   */
  cancel(): void;

  /**
   * Forgets the value, the error and the result. Runs going on go on.
   */
  reset(): void;

  /**
   * Ends the action for good: cancels as `cancel()` does, stops following `runs` and drops every
   * later call. The Observables complete once the last run settled.
   */
  dispose(): void;

  /** The state: emits the current one on subscribe, then every change */
  readonly state: Observable<ActionState<Input, Result>>;
  /** The input of each run as it starts, before its work does */
  readonly started: Observable<Input>;
  /** The result of each successful run */
  readonly succeeded: Observable<Result>;
  /** The error of each failed run; its input is in `settled` */
  readonly failed: Observable<unknown>;
  /** How each run ended. A cancelled or replaced run does not settle. */
  readonly settled: Observable<ActionResult<Input, Result>>;
}

/**
 * The input type of an {@link Action} (or anything with its `started`); of a union, the union of their inputs
 */
export type ActionInput<A> = A extends { readonly started: Observable<infer Input> } ? Input : never;

/**
 * The result type of an {@link Action} (or anything with its `succeeded`); of a union, the union of their results
 */
export type ActionValue<A> = A extends { readonly succeeded: Observable<infer Result> } ? Result : never;
