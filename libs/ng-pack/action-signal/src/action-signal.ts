import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Injector } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { action, type ActionState, isActionFailure } from '@telperion/app-kit/action';
import type { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { constructFetcher, errorDescriber, type FetcherError } from '@telperion/ng-pack/utils';
import { catchError, defer, forkJoin, from, type Observable, of } from 'rxjs';

import type { ActionContext, ActionSignal, ActionSignalOptions, RejectTryCatchResult } from './action-signal.types';

/**
 * Creates a mutation (POST, PATCH, DELETE, …) exposed as signals: the counterpart of `fetcherSignal`
 * for requests (and other work) a user triggers. It is an `action` of `@telperion/app-kit/action`, bound to Angular.
 *
 * Runs come from `run(input)` (and the `runs` option), go through the `strategy` (`exhaust` by default,
 * so a double click sends one request) and end in `result`, `error` and the signal's value. After a
 * success the `reloads` fetchers are reloaded before the action stops being pending.
 *
 * The work of a run is `request`: an `Observable` or a `Promise` whose error or rejection fails the run.
 * Its context gives `http` (`HttpClient`) and `fetcher` (a `constructFetcher()` fetcher without
 * retries), each resolved when the request reads it: a request that reads neither (`getUserMedia`,
 * a messenger request, IndexedDB, …) needs no `HttpClient`. Its `signal` is aborted when the run is
 * cancelled. A request that returns a fetcher's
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
  const { request, strategy, reloads = [], runs, errors, fallback } = options;
  const describe = errorDescriber({ errors, fallback }, injector);
  const core = action<Input, Result>(
    // Whatever it throws, e.g. a context read without a provider, fails that run
    (input, { signal }) => from(request(input, actionContext<E>(injector, signal))),
    { strategy, runs, after: () => reloaded(reloads) },
  );

  injector.get(DestroyRef).onDestroy(core.dispose);

  // The core completes its state once it is disposed and its last run settled, so the signals follow
  // a run that outlives the injector to its end
  const state = toSignal(core.state, { requireSync: true, manualCleanup: true });

  return Object.assign(computed(() => state().value), {
    run: core.run,
    reset: core.reset,
    pending: computed(() => state().pending),
    inputs: computed(() => state().inputs),
    error: computed(() => state().error ?? null),
    message: computed(() => (hasFailed(state()) ? describe(state().error) : null)),
    describe,
    result: computed(() => state().result),
    started: core.started,
    succeeded: core.succeeded,
    failed: core.failed,
    settled: core.settled,
  });
}

/**
 * Whether the state shows a failure. A run that failed with `null` leaves no `error` to see, so an
 * idle action is told by its `result`.
 */
function hasFailed({ error, pending, result }: ActionState<unknown, unknown>): boolean {
  return error !== null || (!pending && result !== null && isActionFailure(result));
}

/**
 * The context of one request. Its getters resolve `http` and `fetcher` when a request reads
 * them, not when the action is created: an action whose request reads neither needs no `HttpClient`,
 * and a missing provider fails the run that reads it. `HttpClient` is a singleton of the injector,
 * so every read gets the same client.
 */
function actionContext<E>(injector: Injector, signal: AbortSignal): ActionContext<E> {
  return {
    signal,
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
 * Reloads the fetchers in parallel and completes once they all have their next value; a reload that
 * fails (e.g. its injector was destroyed) is left to its fetcher
 */
function reloaded(reloads: readonly FetcherSignal<unknown>[]): Observable<unknown> {
  return forkJoin(reloads.map(fetcher => defer(() => fetcher.reload()).pipe(catchError(() => of(null)))));
}
