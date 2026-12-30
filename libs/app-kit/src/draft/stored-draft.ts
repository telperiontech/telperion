import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  concat,
  concatMap,
  debounce,
  distinctUntilChanged,
  endWith,
  filter,
  last,
  map,
  type Observable,
  of,
  race,
  ReplaySubject,
  skip,
  startWith,
  Subject,
  switchMap,
  take,
  takeUntil,
  tap,
  timer,
  withLatestFrom,
} from 'rxjs';

import { identical, same } from './core/same';
import type { Draft, DraftKept, DraftState, TypedFields } from './draft.types';
import type { DraftStore, StoredDraft } from './draft-store';

/** Options of `storedDraft` */
export interface StoredDraftOptions {
  /** Where the draft is kept */
  store: DraftStore;
  /** Its name there: one per record, and per person on a device that people share */
  key: string;
  /**
   * How long typing has to pause before it is written, in milliseconds
   *
   * @default 300
   */
  delay?: number;
}

/** Where the store is: what it has, and whether it is being read or written */
interface Storing {
  readonly has: TypedFields | null;
  readonly busy: boolean;
}

/**
 * Keeps a draft in a store while it is typed, and puts it back when it is created again under the same key. It is a
 * draft like the one it is given: use it in its place.
 *
 * - It is written while typing, not on leaving, which a page often gets no time for. `keep()` writes at once.
 * - What is typed before a slow store has answered wins over what the store has.
 * - The saved values the person started from are kept too. When one has changed since, the typed text still comes back
 *   and the field is in `conflicts`.
 * - It is removed from the store once it is saved or discarded.
 * - Values have to be JSON. A draft with another value in it, such as a `File`, does not count as kept.
 *
 * ```ts
 * const note = storedDraft(draft({ savedBy: add }), { store: keyValueDrafts(() => sessionStorage), key: 'new-note' });
 * ```
 */
export function storedDraft<T extends object>(source: Draft<T>, { store, key, delay = 300 }: StoredDraftOptions): Draft<T> {
  const now$ = new Subject<void>();
  const discarded$ = new Subject<void>();
  const disposed$ = new BehaviorSubject(false);
  const over$ = disposed$.pipe(filter(Boolean));
  const storing$ = new BehaviorSubject<Storing>({ has: null, busy: true });
  const state$ = new ReplaySubject<DraftState<T>>(1);

  combineLatest([source.state$, storing$]).pipe(
    takeUntil(over$),
    map(([state, { has, busy }]) => ({ ...state, kept: keptFor(state, has, store), pending: state.pending || (busy && state.unsaved) })),
  ).subscribe(state$);

  // What is there, or `null` when it does not matter anymore
  const read$: Observable<TypedFields | null> = deferMaybeAsync(() => store.read(key)).pipe(
    map((stored): TypedFields => stored?.fields ?? {}),
    catchError(() => of({})),
    takeUntil(discarded$),
    endWith(null),
    take(1),
  );
  const write = (typed: TypedFields): Observable<Storing> => concat(
    of({ has: null, busy: true }),
    deferMaybeAsync(() => store.write(key, storedForm(typed))).pipe(
      last(null, null),
      map(() => ({ has: typed, busy: false })),
      catchError(() => of({ has: null, busy: false })),
    ),
  );

  read$.pipe(
    tap(fields => source.restore(fields ?? {})),
    withLatestFrom(disposed$),
    switchMap(([fields, over]) => concat(
      of({ has: fields, busy: false }),
      concat(source.state$.pipe(take(1)), source.state$.pipe(takeUntil(over$))).pipe(
        map(({ typed }) => typed),
        distinctUntilChanged(identical),
        // A draft that ended before the store answered could not take the text back: it stays in the store
        map((typed): TypedFields => (over ? { ...fields, ...typed } : typed)),
        // What the store has already is not written again
        startWith(fields),
        distinctUntilChanged((before, after) => !!before && !!after && jsonEqual(storedForm(before), storedForm(after))),
        skip(1),
        filter(typed => !!typed),
        // The end of the draft writes what is still waiting
        debounce(typed => (Object.keys(typed).length ? race(timer(delay), now$) : of(null))),
        concatMap(write),
      ),
    )),
  ).subscribe(storing$);

  return {
    ...source,
    state$: state$.asObservable(),
    discard: () => {
      discarded$.next();
      source.discard();
    },
    keep: () => {
      source.keep();
      now$.next();
    },
    dispose: () => {
      disposed$.next(true);
      source.dispose();
    },
  };
}

/** The draft as the store gets it; an unknown start is left out, an empty one is `null` */
function storedForm(typed: TypedFields): StoredDraft | null {
  const fields = Object.entries(typed).map(([name, { value, ...start }]) => [name, { value, ...('base' in start && { base: start.base ?? null }) }]);

  return fields.length ? { fields: Object.fromEntries(fields) } : null;
}

function keptFor({ typed }: Pick<DraftState<unknown>, 'typed'>, has: TypedFields | null, { permanent }: DraftStore): DraftKept {
  const names = Object.keys(typed);
  // Compared after the way through JSON, where a value that has no JSON form is lost
  const back = JSON.parse(JSON.stringify(has ?? {})) as TypedFields;

  return names.length > 0 && names.every(name => name in back && same(back[name].value, typed[name].value)) && (permanent ? 'permanent' : 'session');
}
