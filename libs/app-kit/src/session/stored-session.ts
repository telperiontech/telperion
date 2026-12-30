import type { ReactiveStorage } from '@telperion/reactive-storage/reactive-storage';
import { exhaustMap, ignoreElements, map, merge, take } from 'rxjs';

import { awake$ } from './core/awake';
import type { SessionSource } from './session-source';

/** Options of {@link storedSession} */
export interface StoredSessionOptions {
  /**
   * The name of the lock that keeps the writes and renewals of every tab apart. Sessions with the same name wait for
   * each other.
   *
   * @default `@telperion/app-kit/session/<store>`
   */
  lock?: string;
}

/**
 * A session whose data, the token included, is kept in a store of `@telperion/reactive-storage`: `localStorage`,
 * IndexedDB, the storage of a browser extension. For clients that hold the token themselves (an extension, a desktop or
 * phone app). A website whose API is on the same site is safer with `cookieSession()`, as scripts can read the store.
 *
 * Every tab hears of a start, a renewal and an end. A page that was asleep reads the store again when it wakes up.
 *
 * ```ts
 * const session = createSession({
 *   source: storedSession<Grant>(new ReactiveWebLocalStorage('my-app'), 'session'),
 *   identity: grant => grant.user.id,
 * });
 * ```
 *
 * @param storage The storage
 * @param store The store that holds the session and nothing else; one per account when there are several
 * @param options The name of the lock
 */
export function storedSession<Data, Store extends string = string>(
  storage: Pick<ReactiveStorage<Store>, 'get' | 'set' | 'delete'>,
  store: Store,
  { lock = `@telperion/app-kit/session/${store}` }: StoredSessionOptions = {},
): SessionSource<Data> {
  const saved$ = storage.get<Data | undefined>(store, '', { fresh: true });
  // Everybody who follows the store hears of what a new read finds
  const readAgain$ = awake$.pipe(exhaustMap(() => saved$.pipe(take(1))), ignoreElements());

  return {
    lock,
    data$: merge(saved$, readAgain$).pipe(map(data => data ?? null)),
    write: data => (data === null ? storage.delete(store) : storage.set(store, '', data)),
  };
}
