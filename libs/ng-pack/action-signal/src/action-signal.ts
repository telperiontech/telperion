import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { constructFetcher, describeHttpError, type FetcherError } from '@telperion/ng-pack/utils';
import {
  catchError,
  concat,
  concatMap,
  defaultIfEmpty,
  defer,
  EMPTY,
  exhaustMap,
  filter,
  forkJoin,
  from,
  map,
  merge,
  mergeMap,
  type Observable,
  type ObservableInput,
  of,
  type OperatorFunction,
  scan,
  share,
  Subject,
  switchMap,
  takeLast,
  throwError,
} from 'rxjs';

import type { ActionResult, ActionSignal, ActionSignalOptions, ActionStrategy, ActionSuccess } from './action-signal.types';
import { type ActionEvent, initialActionState, reduceActionState } from './action-state';

type Flatten = <Input, Event>(project: (input: Input) => ObservableInput<Event>) => OperatorFunction<Input, Event>;

/** The rxjs flattening operator of each strategy */
const FLATTEN: Record<ActionStrategy, Flatten> = {
  exhaust: exhaustMap,
  concat: concatMap,
  merge: mergeMap,
  switch: switchMap,
};

/**
 * Creates a mutation (POST, PATCH, DELETE, …) exposed as signals: the counterpart of `fetcherSignal`
 * for requests a user triggers.
 *
 * Runs come from `run(input)` (and the `runs` option), go through the `strategy` (`exhaust` by default,
 * so a double click sends one request) and end in `result`, `error` and the signal's value. After a
 * success the `reloads` fetchers are reloaded before the action stops being pending.
 *
 * The request is either `request` (an `Observable` or a `Promise`, given `HttpClient`) or `fetch`
 * (a `constructFetcher()` call, given a fetcher, whose `[error, value]` tuple decides the outcome).
 *
 * When the injection context (or `injector`) is destroyed, runs stop: a request in flight is
 * cancelled. A run whose request already succeeded still reloads and settles, so `succeeded` reaches
 * subscribers outside even when a reload removes the component that holds the action.
 *
 * @example
 * ```ts
 * readonly invite = actionSignal({
 *   fetch: (body: InviteRequest, fetcher) => fetcher.post<IssuedInvitation>(`@@/organizations/${this.orgId()}/invitations`, body),
 *   reloads: [this.invitations],
 * });
 *
 * readonly remove = actionSignal({
 *   request: (userId: string, http) => http.delete<void>(`@@/organizations/${this.orgId()}/members/${userId}`),
 *   reloads: [this.members],
 * });
 * ```
 * ```html
 * <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">…</form>
 * <button [disabled]="remove.inputs().includes(member.userId)" (click)="remove.run(member.userId)">Remove</button>
 * @if (remove.message(); as message) { <p role="alert">{{ message }}</p> }
 * ```
 *
 * @param options The request (`request` or `fetch`), the strategy, the fetchers to reload and extra inputs
 * @param injector Needed outside an injection context
 * @returns An {@link ActionSignal}: call it for the last successful result
 */
export function actionSignal<Input = void, Result = unknown, E = FetcherError>(
  options: ActionSignalOptions<Input, Result, E>,
  injector: Injector = inject(Injector),
): ActionSignal<Input, Result> {
  const { strategy = 'exhaust', reloads = [], runs = EMPTY, messages = {} } = options;
  const destroyRef = injector.get(DestroyRef);
  const send = sender(options, injector);
  const runs$ = new Subject<Input>();
  const resets$ = new Subject<void>();
  const attempt = (input: Input): Observable<ActionEvent<Input, Result>> => concat(
    of({ type: 'start' as const, input }),
    defer(() => send(input)).pipe(
      takeLast(1),
      defaultIfEmpty(undefined as Result),
      // A request still in flight is cancelled with the injector; a run whose request succeeded
      // still reloads and settles, also when a reload removes the component that holds the action
      takeUntilDestroyed(destroyRef),
      switchMap(value => reloaded(reloads).pipe(map((): ActionSuccess<Input, Result> => ({ input, value })))),
      catchError((error: unknown) => of<ActionResult<Input, Result>>({ input, error })),
      map(result => ({ type: 'settle' as const, result })),
    ),
  );
  const events$ = merge(runs$, runs).pipe(
    // No new runs once the injector is destroyed; the runs in flight end as described above
    takeUntilDestroyed(destroyRef),
    FLATTEN[strategy](attempt),
    share(),
  );
  const settled = events$.pipe(
    filter(event => event.type === 'settle'),
    map(({ result }) => result),
  );
  const state = toSignal(
    merge(events$, resets$.pipe(map(() => ({ type: 'reset' as const })))).pipe(
      scan(reduceActionState<Input, Result>(strategy), initialActionState<Input, Result>()),
    ),
    { initialValue: initialActionState<Input, Result>(), injector },
  );
  const value = computed(() => state().value);
  const failure = computed(() => state().failure);

  return Object.assign(value, {
    run: (input: Input) => runs$.next(input),
    reset: () => resets$.next(),
    pending: computed(() => state().inputs.length > 0),
    inputs: computed(() => state().inputs),
    error: computed(() => failure()?.error ?? null),
    message: computed(() => {
      const failed = failure();

      return failed ? statusMessage(failed.error, messages) ?? describeHttpError(failed.error) : null;
    }),
    result: computed(() => state().result),
    succeeded: settled.pipe(
      filter((result): result is ActionSuccess<Input, Result> => 'value' in result),
      map(({ value }) => value),
    ),
    settled,
  });
}

/**
 * The `messages` option's text for a failed request's status, if it has one
 */
function statusMessage(error: unknown, messages: Readonly<Partial<Record<number, string>>>): string | undefined {
  return error instanceof HttpErrorResponse ? messages[error.status] : undefined;
}

/**
 * Sends one run's request as an `Observable` that fails when the run fails, whichever form the options use
 */
function sender<Input, Result, E>(options: ActionSignalOptions<Input, Result, E>, injector: Injector): (input: Input) => Observable<Result> {
  if (options.fetch) {
    const { fetch } = options;
    const fetcher = constructFetcher(injector).withRetry<E>({ count: 0 });

    return input => from(fetch(input, fetcher)).pipe(
      // A null error slot means success; TypeScript can't narrow the tuple on a generic error type
      switchMap(([error, value]) => (error === null ? of(value as Result) : throwError(() => error))),
    );
  }

  const { request } = options;
  const http = injector.get(HttpClient);

  return input => from(request(input, http));
}

/**
 * Reloads the fetchers in parallel and emits once they all have their next value; a reload that
 * fails (e.g. its injector was destroyed) is left to its fetcher
 */
function reloaded(reloads: readonly FetcherSignal<unknown>[]): Observable<unknown> {
  return reloads.length === 0
    ? of(null)
    : forkJoin(reloads.map(fetcher => defer(() => fetcher.reload()).pipe(catchError(() => of(null)))));
}
