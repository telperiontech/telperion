import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import { BehaviorSubject, combineLatest, defer, filter, map, merge, type Observable, of, race, switchMap, take, timer } from 'rxjs';

import type { DraftEntry, DraftEntryOptions, DraftGroup, DraftGroupOptions, DraftSource } from './draft-group.types';

type Entries = Observable<readonly DraftEntry[]>;

/**
 * Creates a group: the drafts of one place, and the question whether that place may be left. It knows no router and no
 * window: whoever leaves the place asks `leave()` first.
 *
 * @example
 * ```ts
 * const drafts = createDrafts({ ask: labels => showAlert(`Not saved yet: ${labels.join(', ')}`) });
 *
 * drafts.add(title, { label: 'Title', flush: saveTitle }); // a field that saves by itself
 * drafts.leave().subscribe(leaves => leaves && goBack());
 * ```
 */
export function createDrafts({ ask, parent, patience = 2000 }: DraftGroupOptions): DraftGroup {
  const parts$ = new BehaviorSubject<readonly Entries[]>([]);
  const join = (entries$: Entries): (() => void) => {
    parts$.next([...parts$.value, entries$]);

    return () => parts$.next(parts$.value.filter(part => part !== entries$));
  };
  // Not shared: each subscription starts with what the drafts say at that moment
  const entries$: Entries = parts$.pipe(
    switchMap(parts => (parts.length ? combineLatest(parts) : of([]))),
    map(parts => parts.flat()),
  );
  const flush = (): void => void entries$.pipe(take(1)).subscribe(entries => entries.forEach(entry => entry.flush()));
  const askHere = ask ?? (labels => parent!.ask(labels));
  const group: DraftGroup = {
    entries$,
    add: (source, options) => join(entryOf(source, options)),
    join: child => join(child.entries$),
    flush,
    leave: () => defer(() => {
      flush();

      const lost$ = entries$.pipe(map(entries => entries.filter(({ unsaved, kept }) => unsaved && !kept)));
      const nothingLost$ = lost$.pipe(filter(lost => !lost.length), map(() => true));
      const answered$ = race(lost$.pipe(filter(lost => !lost.some(({ pending }) => pending))), timer(patience)).pipe(
        take(1),
        switchMap(() => lost$.pipe(take(1))),
        switchMap(lost => deferMaybeAsync(() => askHere(lost.map(({ label }) => label)))),
      );

      // Everything may get saved while the question is open: then there is nothing left to ask
      return merge(nothingLost$, answered$).pipe(take(1));
    }),
    ask: askHere,
    dispose: () => leaveParent(),
  };
  const leaveParent = parent?.join(group) ?? (() => undefined);

  return group;
}

function entryOf(source: DraftSource, { label, flush }: DraftEntryOptions): Entries {
  const read = typeof label === 'function' ? label : () => label;

  return source.state$.pipe(map(({ unsaved, pending, kept }) => [{
    source,
    get label() {
      return read();
    },
    unsaved,
    pending,
    kept,
    flush: () => {
      source.keep?.();
      flush?.();
    },
  }]));
}
