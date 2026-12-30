import { fromMaybeAsync, type MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import { defer, isObservable, merge, type Observable, Subject } from 'rxjs';

import { replayed } from './core/replayed';

/** Why the data of a source is written: a new session, the same one renewed, or its end */
export type SessionChange = 'start' | 'renewal' | 'end';

/**
 * Where a session is kept, when it can be written there: a stream of what is saved, and a write.
 * `storedSession()` and `cookieSession()` are two of them; write your own for another place, e.g. the main process
 * of a desktop app.
 *
 * @template Data What a session holds; `null` is no session
 */
export interface SessionSource<Data> {
  /** Emits what is saved at the moment of subscribing, then every change, also one made by another tab or window */
  readonly data$: Observable<Data | null>;

  /**
   * Saves `data`, `null` for the end of the session. Done once the returned Promise or Observable is; from then on
   * a new subscriber of `data$` gets it.
   */
  write(data: Data | null, change: SessionChange): MaybeAsync<unknown>;

  /** The name of the Web Lock that keeps writes and renewals of every tab apart; without one only this page's are */
  readonly lock?: string;

  /** Renews the session, for a source that knows how; the `renew` option of the session comes before it */
  renew?(data: Data): MaybeAsync<Data | null>;

  /** Told whose session it is, each time that changes: the `identity`, or `null` for no session */
  identified?(identity: string | null): void;
}

/** What a session can come from: a source, or data that is only read, given now, later or as a stream */
export type SessionInput<Data> = SessionSource<Data> | MaybeAsync<Data | null>;

function isSessionSource<Data>(input: SessionInput<Data>): input is SessionSource<Data> {
  const { data$, write } = (input ?? {}) as Partial<SessionSource<Data>>;

  return isObservable(data$) && typeof write === 'function';
}

/** Data that is only read, as a source: what a renewal answers stays in memory, until the data changes */
function memorySource<Data>(input: MaybeAsync<Data | null>): SessionSource<Data> {
  const written = new Subject<Data | null>();
  const data$ = defer(() => merge(fromMaybeAsync(input), written));

  return { data$: replayed(data$), write: data => written.next(data) };
}

/** Any input of a session as a source, so the rest knows one form */
export function sessionSource<Data>(input: SessionInput<Data>): SessionSource<Data> {
  return isSessionSource(input) ? input : memorySource(input);
}
