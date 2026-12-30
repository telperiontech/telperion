import { oneByOne } from '@telperion/rx-utils/operators/one-by-one';
import { catchError, distinctUntilChanged, filter, map, merge, NEVER, of, ReplaySubject, scan, startWith, Subject, takeUntil } from 'rxjs';

import { type DraftEvent, emptyDraft, namedFields, reduceDraft, stateOfDraft } from './core/draft-model';
import { identical } from './core/same';
import type { Draft, DraftOptions, DraftState } from './draft.types';

/**
 * Creates a draft: what somebody typed over a saved copy and has not saved yet. It draws nothing, saves nothing and
 * knows no form; it only keeps the two copies and tells their difference.
 *
 * It follows its sources at once, until `dispose()`.
 *
 * @example
 * ```ts
 * const save = action((change: Partial<Item>) => api.patch(id, change));
 * const title = draft({ saved$: item$, savedBy: save });
 *
 * title.edit({ title: 'New' });
 * title.changes$.subscribe(changes => render(changes)); // { title: 'New' }
 * save.run({ title: 'New' }); // once it succeeds: {}
 * ```
 *
 * @param options The saved copy and the action that saves the draft
 */
export function draft<T extends object, Input = Partial<T>>({
  saved$ = of({}),
  savedBy = { started: NEVER, settled: NEVER },
  sent = (input, value) => namedFields(input, Object.keys(value)) as Partial<T>,
}: DraftOptions<T, Input> = {}): Draft<T> {
  const told$ = new Subject<DraftEvent>();
  const disposed$ = new Subject<void>();
  const state$ = new ReplaySubject<DraftState<T>>(1);
  const tell = (event: DraftEvent): void => told$.next(event);

  merge(
    told$,
    saved$.pipe(
      filter(values => !!values),
      map((values): DraftEvent => ({ type: 'saved', values: { ...values } })),
      // Reading the record failed: whoever reads it shows that. What was typed is still here
      catchError(() => NEVER),
    ),
    savedBy.started.pipe(map((input): DraftEvent => ({ type: 'started', input, sent: value => ({ ...sent(input, value as Partial<T>) }) }))),
    savedBy.settled.pipe(map((result): DraftEvent => ({ type: 'settled', result }))),
  ).pipe(
    takeUntil(disposed$),
    // One at a time: an edit made by a subscriber of the state waits
    oneByOne(),
    scan(reduceDraft, emptyDraft),
    startWith(emptyDraft),
    map(model => stateOfDraft<T>(model)),
  ).subscribe(state$);

  return {
    state$: state$.asObservable(),
    value$: state$.pipe(map(({ value }) => value), distinctUntilChanged(identical)),
    changes$: state$.pipe(map(({ changes }) => changes), distinctUntilChanged(identical)),
    edit: values => tell({ type: 'edit', values: { ...values } }),
    discard: () => tell({ type: 'discard' }),
    reset: values => tell({ type: 'reset', values: { ...values } }),
    restore: typed => tell({ type: 'restore', typed }),
    keep: () => undefined,
    dispose: () => disposed$.next(),
  };
}
