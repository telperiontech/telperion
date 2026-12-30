import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import {
  BehaviorSubject, defer, distinctUntilChanged, exhaustMap, filter, first, ignoreElements, map, merge, type Observable, of,
  skip, Subject, switchMap, take, takeUntil,
} from 'rxjs';

import { awake$ } from './core/awake';
import { exclusively } from './core/exclusively';
import { replayed } from './core/replayed';
import type { SessionSource } from './session-source';

/** Options of {@link cookieSession} */
export interface CookieSessionOptions<Data> {
  /**
   * Asks the server for the session of the browser's cookie, e.g. `POST /auth/refresh`: its data, or `null` when there
   * is none. An error means it is not known. Also the way the session is renewed.
   */
  ask: () => MaybeAsync<Data | null>;

  /** The app's name, for the mark in `localStorage` (`<mark>/session-identity`) and the lock */
  mark: string;
}

/**
 * A session whose long-lived token is in an `httpOnly` cookie, which scripts cannot read. Its data, with a short-lived
 * access token, is only in the memory of the page.
 *
 * The server is asked once per page load, when somebody first wants to know the session, and to renew it. The other
 * tabs are told by a mark in `localStorage` that holds the `identity` and no token: when a session ends in one tab it
 * ends in all, and when somebody else signs in, the others ask the server again.
 *
 * ```ts
 * const session = createSession({
 *   source: cookieSession({ ask: () => api.refresh(), mark: 'my-app' }),
 *   identity: grant => grant.user.id,
 * });
 * ```
 */
export function cookieSession<Data>({ ask, mark }: CookieSessionOptions<Data>): SessionSource<Data> {
  const store = 'session-identity';
  const storage = new ReactiveWebLocalStorage(mark);
  const lock = `@telperion/app-kit/session/${mark}`;
  // Of its own: a renewal, which holds the other one, may have to ask as well
  const inTurn = exclusively(`${lock}/ask`);
  const asked$ = inTurn(() => deferMaybeAsync(ask).pipe(first()));
  const written = new Subject<Data | null>();
  // An answer that was asked for before a start or an end is about the session before it
  const answered$ = asked$.pipe(takeUntil(written));
  const identity$ = new BehaviorSubject<string | null | undefined>(undefined);
  const marked$ = storage.get<string | undefined>(store).pipe(map(identity => identity ?? null));
  const readAgain$ = awake$.pipe(exhaustMap(() => storage.get(store, '', { fresh: true }).pipe(take(1))), ignoreElements());
  // What the mark says on arrival is no news: the server is asked anyway
  const elsewhere$: Observable<Data | null> = merge(marked$.pipe(distinctUntilChanged(), skip(1)), readAgain$).pipe(
    filter(identity => identity !== identity$.value),
    switchMap(identity => (identity === null ? of(null) : answered$)),
  );

  return {
    lock,
    data$: replayed(defer(() => merge(answered$, elsewhere$, written))),
    write: data => written.next(data),
    renew: () => asked$,
    identified: identity => {
      identity$.next(identity);
      void storage.set(store, '', identity ?? undefined);
    },
  };
}
