import { DestroyRef, type Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { type ActionSignal, isActionSuccess } from '@telperion/ng-pack/action-signal';
import { distinctUntilChanged, filter, map, mergeMap, NEVER, type Observable, of, shareReplay, switchMap, take, tap } from 'rxjs';

import { DialogPresence } from './dialog-presence';
import type { DialogSignal } from './dialog-signal';

/** What `dialogSignal` uses of an `actionSignal`: any action is one, whatever its input and result */
export type DialogAction = Pick<ActionSignal<unknown, unknown>, 'reset' | 'started' | 'settled'>;

/** Where the target of a dialog is kept: in memory, or in the address */
export interface DialogSource<T> {
  /** The target now and after each change, `null` while the dialog is closed */
  readonly target: Observable<T | null>;
  /**
   * Whether a `close()` is being decided, by somebody who may refuse it: the target stays until then. It has to turn
   * `false` after the target of an agreed close is `null`
   */
  readonly closing: Observable<boolean>;
  open(target: T): void;
  close(): void;
}

/**
 * A `DialogSignal` over a target kept anywhere. Every opening resets the action, whoever opened it; a run that
 * starts after it and succeeds closes the dialog. Internal: shared by `dialogSignal` and `queryDialog`.
 */
export function dialogOver<T>(source: DialogSource<T>, action: DialogAction | undefined, injector: Injector): DialogSignal<T> {
  const presence = new DialogPresence(toSignal(source.closing, { initialValue: false, injector }));
  const succeeded = action ? succeededSince(action) : () => NEVER;
  const opened$ = source.target.pipe(
    tap(target => target !== null && action?.reset()),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  const target$ = opened$.pipe(distinctUntilChanged());
  const shown$ = target$.pipe(switchMap(target => (target === null ? presence.gone().pipe(map(() => null)) : of(target))));
  const shown = toSignal(shown$, { initialValue: null, injector });
  const target = toSignal(target$, { initialValue: null, injector });

  // Each opening listens for successes of its own; closing, or another target, stops listening
  opened$.pipe(
    switchMap(target => (target === null ? NEVER : succeeded())),
    takeUntilDestroyed(injector.get(DestroyRef)),
  ).subscribe(() => source.close());

  return Object.assign(DialogPresence.attach(target, presence), {
    open: (next: T) => source.open(next),
    close: () => source.close(),
    shown,
  });
}

/** Emits whenever a run that starts after the subscription succeeds: a close can be refused, and the next success tries again */
function succeededSince({ started, settled }: DialogAction) {
  const succeeded = settled.pipe(filter(isActionSuccess));

  return () => started.pipe(
    mergeMap(input => succeeded.pipe(filter(result => result.input === input), take(1))),
  );
}
