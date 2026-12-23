import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { constructFetcher, describeHttpError, type FetcherError, HTTP_ERROR_MESSAGES, mergeHttpErrorMessages } from '@telperion/ng-pack/utils';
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
} from 'rxjs';

import type {
  ActionContext,
  ActionResult,
  ActionSignal,
  ActionSignalOptions,
  ActionStrategy,
  ActionSuccess,
  RejectTryCatchResult,
} from './action-signal.types';
import { isActionFailure, isActionSuccess } from './action-result';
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
 * for requests (and other work) a user triggers.
 *
 * Runs come from `run(input)` (and the `runs` option), go through the `strategy` (`exhaust` by default,
 * so a double click sends one request) and end in `result`, `error` and the signal's value. After a
 * success the `reloads` fetchers are reloaded before the action stops being pending.
 *
 * The work of a run is `request`: an `Observable` or a `Promise` whose error or rejection fails the run.
 * Its context gives `http` (`HttpClient`) and `fetcher` (a `constructFetcher()` fetcher without
 * retries), each resolved when the request reads it: a request that reads neither (`getUserMedia`,
 * a messenger request, IndexedDB, …) needs no `HttpClient`. A request that returns a fetcher's
 * `[error, value]` tuple does not compile: throw its error and return its value.
 *
 * When the injection context (or `injector`) is destroyed, runs stop: a request in flight is
 * cancelled. A run whose request already succeeded still reloads and settles, so `succeeded` reaches
 * subscribers outside even when a reload removes the component that holds the action.
 *
 * @example
 * ```ts
 * readonly remove = actionSignal({
 *   request: (userId: string, { http }) => http.delete<void>(`@@/organizations/${this.orgId()}/members/${userId}`),
 *   reloads: [this.members],
 * });
 *
 * // Several calls in a row through the fetcher's tuples
 * readonly invite = actionSignal({
 *   request: async (body: InviteRequest, { fetcher }) => {
 *     const [error, invitation] = await fetcher.post<IssuedInvitation>(`@@/organizations/${this.orgId()}/invitations`, body);
 *     if (error) throw error;
 *     // The invitation stands even when the email fails, so that error is not thrown
 *     await fetcher.post<void>(`@@/invitations/${invitation.id}/email`, null);
 *     return invitation;
 *   },
 *   reloads: [this.invitations],
 * });
 *
 * // Not an HTTP request: asks for the camera and the microphone
 * readonly media = actionSignal({
 *   request: (constraints: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(constraints),
 * });
 *
 * // A messenger request to the host window (`@Request('call/join', { single: true })` returns a Promise)
 * readonly join = actionSignal({
 *   request: (roomId: string) => this.#hostClient.join(roomId),
 * });
 * ```
 * ```html
 * <form (tngValidSubmit)="invite.run($event)" [tngResetOn]="invite.succeeded">…</form>
 * <button [disabled]="remove.inputs().includes(member.userId)" (click)="remove.run(member.userId)">Remove</button>
 * @if (remove.message(); as message) { <p role="alert">{{ message }}</p> }
 * <button [disabled]="media.pending()" (click)="media.run({ audio: true, video: true })">Turn on the camera</button>
 * @if (media.message(); as message) { <p role="alert">{{ message }}</p> }
 * ```
 *
 * @param options The request, the strategy, the fetchers to reload and extra inputs
 * @param injector Needed outside an injection context
 * @returns An {@link ActionSignal}: call it for the last successful result
 */
export function actionSignal<Input = void, Result = unknown, E = FetcherError>(
  options: ActionSignalOptions<Input, Result, E> & RejectTryCatchResult<Result>,
  injector: Injector = inject(Injector),
): ActionSignal<Input, Result> {
  const { request, strategy = 'exhaust', reloads = [], runs = EMPTY, messages, codes, offline, fallback } = options;
  const destroyRef = injector.get(DestroyRef);
  const context = actionContext<E>(injector);
  // The app's defaults (provideHttpErrorMessages) under the action's own messages; none in an injector without root
  const messageOptions = mergeHttpErrorMessages(injector.get(HTTP_ERROR_MESSAGES, {}), { codes, statuses: messages, offline, fallback });
  // Called inside the run's `defer`: whatever it throws, e.g. a context read without a provider, fails that run
  const send = (input: Input): Observable<Result> => from(request(input, context));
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

      return failed ? describeHttpError(failed.error, messageOptions) : null;
    }),
    result: computed(() => state().result),
    started: events$.pipe(
      filter(event => event.type === 'start'),
      map(({ input }) => input),
    ),
    succeeded: settled.pipe(
      filter(isActionSuccess),
      map(({ value }) => value),
    ),
    failed: settled.pipe(
      filter(isActionFailure),
      map(({ error }) => error),
    ),
    settled,
  });
}

/**
 * The context of an action's requests. Its getters resolve `http` and `fetcher` when a request reads
 * them, not when the action is created: an action whose request reads neither needs no `HttpClient`,
 * and a missing provider fails the run that reads it. `HttpClient` is a singleton of the injector,
 * so every read gets the same client.
 */
function actionContext<E>(injector: Injector): ActionContext<E> {
  return {
    get http() {
      return injector.get(HttpClient);
    },
    get fetcher() {
      // Retries off: a mutation is never sent twice unless the request asks for it with `withRetry()`
      return constructFetcher(injector).withRetry<E>({ count: 0 });
    },
  };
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
