import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import {
  catchError, concat, connect, defaultIfEmpty, defer, distinctUntilChanged, EMPTY, filter, first, ignoreElements, last,
  lastValueFrom, map, merge, type Observable, observeOn, of, queueScheduler, ReplaySubject, scan, share, startWith,
  Subject, switchMap, take, takeUntil, tap, throwError, timeout,
} from 'rxjs';

import type { FacetSources, RunOptions, SessionEnd, SessionOptions, SessionState, WritableSession } from '../session.types';
import { SessionMissing } from '../session-missing';
import { type SessionChange, type SessionSource, sessionSource } from '../session-source';
import { type Exclusively, exclusively } from './exclusively';
import { facetEvents } from './facet-events';
import { replayed } from './replayed';
import { sameState, type SessionEvent, type SessionModel, sessionReducer, sessionState, UNKNOWN_SESSION } from './session-model';

/** The session behind `createSession` */
export class LiveSession<Data, Facets extends FacetSources<Data>> implements WritableSession<Data, Facets> {
  /** Data is renewed this long before it expires, so that it does not expire on its way */
  static readonly #MARGIN = 30_000;

  /** A renewal without an answer lets the others go on after this long */
  static readonly #RENEWAL_LIMIT = 30_000;

  /** Whose session it is once that is known, and only when that changes */
  static #identities(model$: Observable<SessionModel<unknown>>): Observable<string | null> {
    return model$.pipe(filter(({ data }) => data !== undefined), map(({ identity }) => identity), distinctUntilChanged());
  }

  static #failed(error: unknown): Observable<never> {
    return throwError(() => error);
  }

  readonly #source: SessionSource<Data>;
  readonly #identity: (data: Data) => string;
  readonly #renew: (data: Data) => Observable<Data | null>;
  readonly #expiresIn: (data: Data) => number;
  /** How long before its end data counts as expired; nothing is gained by it when it cannot be renewed */
  readonly #margin: number;
  readonly #exclusively: Exclusively;

  readonly #events = new Subject<SessionEvent<Data>>();
  readonly #reads = new Subject<void>();
  /** The app starts or ends a session: a renewal of the old one has no use any more */
  readonly #replaced = new Subject<void>();
  readonly #disposed = new ReplaySubject<void>(1);

  readonly #model$: Observable<SessionModel<Data>>;
  /** The one renewal everybody waits for */
  readonly #renewal$: Observable<Data | null>;

  readonly state$: Observable<SessionState<Data, Facets>>;
  readonly identity$: Observable<string | null>;

  constructor({ source, identity, renew, expiresAt, facets }: SessionOptions<Data, Facets>) {
    this.#source = sessionSource(source);
    this.#identity = identity;

    const renewing = renew ?? this.#source.renew;

    this.#renew = data => deferMaybeAsync(() => renewing?.(data) ?? null);
    this.#margin = renewing ? LiveSession.#MARGIN : 0;
    this.#expiresIn = data => Number(expiresAt?.(data) ?? Infinity) - Date.now();
    this.#exclusively = exclusively(this.#source.lock);

    const read$ = concat(of<SessionEvent<Data>>({ type: 'reading' }), defer(() => this.#source.data$).pipe(
      map((data): SessionEvent<Data> => ({ type: 'saved', data })),
      catchError((error: unknown) => of<SessionEvent<Data>>({ type: 'failed', error })),
    ));

    this.#model$ = replayed(merge(this.#events, this.#reads.pipe(startWith(undefined), switchMap(() => read$))).pipe(
      // What a subscriber causes comes after what it was told, for every subscriber
      observeOn(queueScheduler),
      scan(sessionReducer(identity), UNKNOWN_SESSION as SessionModel<Data>),
      startWith(UNKNOWN_SESSION as SessionModel<Data>),
      connect(model$ => merge(
        model$,
        facetEvents(model$, facets ?? ({} as Facets)).pipe(tap(event => this.#events.next(event)), ignoreElements()),
        LiveSession.#identities(model$).pipe(tap(current => this.#source.identified?.(current)), ignoreElements()),
      )),
      takeUntil(this.#disposed),
    ));
    // Replayed, so everybody gets the same object until something changes
    this.state$ = replayed(this.#model$.pipe(distinctUntilChanged<SessionModel<Data>>(sameState), map(model => sessionState<Data, Facets>(model))));
    this.identity$ = LiveSession.#identities(this.#model$);
    this.#renewal$ = this.#current().pipe(
      switchMap(stale => (stale === null ? of(null) : this.#exclusively(() => this.#renewed(stale)))),
      takeUntil(this.#replaced),
      // Kept without subscribers: what the server renewed must be saved, also when nobody waits for it any more
      share({ resetOnRefCountZero: false }),
    );
  }

  readonly run = <Result>(
    work: (data: Data) => MaybeAsync<Result>,
    { refused = () => undefined, otherwise = () => LiveSession.#failed(new SessionMissing()) }: RunOptions<Result, keyof Facets & string> = {},
  ): Observable<Result> => {
    const attempt = (data: Data, again: (error: unknown) => Observable<Result>) => deferMaybeAsync(() => work(data)).pipe(
      catchError((error: unknown) => deferMaybeAsync(() => refused(error)).pipe(
        take(1),
        defaultIfEmpty(undefined),
        switchMap(name => (name === 'session' ? again(error) : this.#absent(name, data, error))),
      )),
    );
    const repeated = (data: Data, error: unknown) => this.#after(data).pipe(
      switchMap(next => (this.#same(next, data) ? attempt(next, LiveSession.#failed) : LiveSession.#failed(error))),
    );
    const once = (data: Data) => this.#usable(data).pipe(
      switchMap(usable => (this.#same(usable, data)
        ? attempt(usable, error => repeated(usable, error))
        : LiveSession.#failed(new SessionMissing()))),
    );

    return this.#current().pipe(switchMap(data => (data === null ? deferMaybeAsync(otherwise) : once(data))));
  };

  readonly refuse = (name: 'session' | (keyof Facets & string)): void => {
    this.#current().pipe(
      switchMap(data => (data === null ? EMPTY : name === 'session' ? this.#after(data) : this.#absent(name, data, null))),
      // It is in the `error` of the state
      catchError(() => EMPTY),
      takeUntil(this.#disposed),
    ).subscribe();
  };

  readonly retry = (): void => this.#reads.next();

  readonly start = (data: Data): Promise<void> => this.#replace(data, 'start', null);

  readonly end = (): Promise<void> => this.#replace(null, 'end', 'here');

  readonly dispose = (): void => this.#disposed.next();

  /** The data now, once it is known; fails when it could not be read */
  #current(): Observable<Data | null> {
    return defer(() => this.#model$).pipe(
      first(({ data, error }) => data !== undefined || error !== null),
      switchMap(({ data, error }) => (data === undefined ? LiveSession.#failed(error) : of(data))),
    );
  }

  /** Whether `data` is a session, with the same identity as `other` */
  #same(data: Data | null, other: Data): data is Data {
    return data !== null && this.#identity(data) === this.#identity(other);
  }

  /** Data that works now: renewed when it is about to expire. One that cannot be renewed now is used to its end */
  #usable(data: Data): Observable<Data | null> {
    return this.#expiresIn(data) > this.#margin
      ? of(data)
      : this.#after(data).pipe(catchError((error: unknown) => (this.#expiresIn(data) > 0 ? of(data) : LiveSession.#failed(error))));
  }

  /** What follows data that does not work: what there is now, when that is something else already, or a renewal */
  #after(stale: Data): Observable<Data | null> {
    return this.#current().pipe(
      switchMap(data => (jsonEqual(data, stale) ? this.#renewal$ : of(data))),
      defaultIfEmpty(null),
    );
  }

  /** Renews what is saved, unless somebody else did while this waited for its turn */
  #renewed(stale: Data): Observable<Data | null> {
    const spent = (saved: Data) => jsonEqual(saved, stale) || this.#expiresIn(saved) <= this.#margin;

    return this.#saved().pipe(
      switchMap(saved => (saved !== null && spent(saved) ? this.#renewSaved(saved) : of(saved))),
      tap({ error: (error: unknown) => this.#events.next({ type: 'failed', error }) }),
    );
  }

  /** Saves the renewed data, if the session it belongs to is still the one that is saved */
  #renewSaved(data: Data): Observable<Data | null> {
    const save = (next: Data | null) => (next === null ? this.#write(null, 'end', 'refused') : this.#write(next, 'renewal', null));

    return this.#renew(data).pipe(
      timeout({ first: LiveSession.#RENEWAL_LIMIT }),
      first(),
      switchMap(next => this.#saved().pipe(switchMap(saved => (this.#same(saved, data) ? save(next) : of(saved))))),
    );
  }

  /** What is saved at this moment */
  #saved(): Observable<Data | null> {
    return defer(() => this.#source.data$).pipe(first(), tap(data => this.#events.next({ type: 'saved', data })));
  }

  /** Saves `data` and gives it; the state has it by then */
  #write(data: Data | null, change: SessionChange, reason: SessionEnd | null): Observable<Data | null> {
    return deferMaybeAsync(() => {
      this.#events.next({ type: 'ending', reason });

      return this.#source.write(data, change);
    }).pipe(
      defaultIfEmpty(null),
      last(),
      tap({
        next: () => this.#events.next({ type: 'saved', data }),
        error: () => this.#events.next({ type: 'ending', reason: null }),
      }),
      map(() => data),
    );
  }

  #replace(data: Data | null, change: SessionChange, reason: SessionEnd | null): Promise<void> {
    this.#replaced.next();

    // Followed first, so a source that is only in memory has somebody who hears of the write
    return lastValueFrom(this.#model$.pipe(
      take(1),
      switchMap(() => this.#exclusively(() => this.#write(data, change, reason))),
      map(() => undefined),
    ));
  }

  /** Fails with `error`; when it names a facet, that one is `null` from now on */
  #absent(name: string | undefined, data: Data, error: unknown): Observable<never> {
    return concat(
      defer(() => {
        if (name !== undefined) this.#events.next({ type: 'facet', identity: this.#identity(data), name, value: null });

        return EMPTY;
      }),
      LiveSession.#failed(error),
    );
  }
}
