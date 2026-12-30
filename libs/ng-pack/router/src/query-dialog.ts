import { Location } from '@angular/common';
import { DestroyRef, inject, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute, type Event, NavigationCancel, NavigationCancellationCode, NavigationEnd, NavigationError, NavigationSkipped, Router,
} from '@angular/router';
import { type DialogAction, type DialogSignal, ɵdialogOver, type ɵDialogSource } from '@telperion/ng-pack/dialog';
import { SerialQueue } from '@telperion/rx-utils/serial-queue';
import {
  combineLatest, concat, defer, distinctUntilChanged, EMPTY, exhaustMap, filter, ignoreElements, map, merge, type Observable, of, startWith,
  Subject, switchMap, take, withLatestFrom,
} from 'rxjs';

import type { ParamSignalOptions } from './param-signal';

/**
 * Options of {@link queryDialog}
 */
export interface QueryDialogOptions extends ParamSignalOptions {
  /**
   * The action the dialog runs, as in `dialogSignal`: opening resets it, and its success closes the dialog
   */
  action?: DialogAction;
}

/**
 * A `dialogSignal` whose target is a query parameter of the page (`?item=42`), so the open dialog has an address: it
 * can be linked to, survives a reload, and Back closes it. Bind it with `[tngDialog]` like any other.
 *
 * - `open(target)` navigates, so the dialog opens when the router is done. Opening it for another target while it is
 *   open replaces the address and adds no history entry. A `routerLink` with the parameter opens it as well.
 * - `close()` takes back the history entry that `open` added, so Back does not open the dialog again. Without one (the
 *   page was opened with the dialog's address, or through a link) it takes the parameter out of the address.
 * - A close that the route refuses, because something typed is not saved, shows the dialog again.
 * - The other parameters and the fragment stay as they are.
 *
 * The target is the text in the address: never empty, and written by anyone, so look the item up by it and show what
 * to do when there is none.
 *
 * @example
 * ```ts
 * readonly item = queryDialog('item');
 * readonly details = fetcherSignal(() => this.item.shown() && `/api/items/${this.item.shown()}`);
 * ```
 * ```html
 * <button (click)="item.open('42')">Open</button>
 *
 * <dialog [tngDialog]="item">
 *   @if (item.shown(); as id) { <app-item [id]="id" /> }
 * </dialog>
 * ```
 *
 * @param name The query parameter's name
 * @param options The action the dialog runs, and the injector outside an injection context
 */
export function queryDialog(name: string, { action, injector = inject(Injector) }: QueryDialogOptions = {}): DialogSignal<string> {
  return ɵdialogOver(new QueryDialogSource(name, injector), action, injector);
}

/** The target of a dialog in a query parameter of the address */
class QueryDialogSource implements ɵDialogSource<string> {
  /** In the state of a history entry: the parameter of the dialog that `open` added the entry for */
  static readonly #OPENED = 'tngQueryDialog';

  static readonly #queues = new WeakMap<Router, SerialQueue>();

  /**
   * One queue for all dialogs of a router: a dialog opened right after a close, also after that of another one, waits
   * for it, or the step back in the history would take the new entry with it
   */
  static #movesOf(router: Router): SerialQueue {
    const queue = QueryDialogSource.#queues.get(router) ?? new SerialQueue();

    QueryDialogSource.#queues.set(router, queue);

    return queue;
  }

  readonly target: Observable<string | null>;
  readonly #router: Router;
  readonly #location: Location;
  readonly #moves: SerialQueue;
  readonly #opens = new Subject<string>();
  readonly #closes = new Subject<void>();

  constructor(readonly name: string, injector: Injector) {
    this.#router = injector.get(Router);
    this.#location = injector.get(Location);

    this.#moves = QueryDialogSource.#movesOf(this.#router);

    const value$ = injector.get(ActivatedRoute).queryParamMap.pipe(map(params => params.get(name) || null), distinctUntilChanged());
    // Closed at once, before the router is done: a dialog that closed by itself is closed already. The element reports
    // that also after Back, so a close without a value, or during another, is none
    const leaving$ = this.#closes.pipe(
      withLatestFrom(value$),
      filter(([, value]) => value !== null),
      exhaustMap(() => concat(of(true), this.#move(() => this.#leave()), of(false))),
      startWith(false),
    );

    this.target = combineLatest([value$, leaving$]).pipe(map(([value, leaving]) => (leaving ? null : value)), distinctUntilChanged());

    this.#opens.pipe(
      switchMap(next => this.#move(() => this.#enter(next))),
      takeUntilDestroyed(injector.get(DestroyRef)),
    ).subscribe();
  }

  open(target: string): void {
    this.#opens.next(target);
  }

  close(): void {
    this.#closes.next();
  }

  /** The dialog that the current history entry was added for */
  get #opened(): unknown {
    return (this.#location.getState() as Record<string, unknown> | null)?.[QueryDialogSource.#OPENED];
  }

  /** A new history entry, marked as the dialog's, or the one of the open dialog with another target */
  #enter(next: string): void {
    const value = this.#router.parseUrl(this.#router.url).queryParamMap.get(this.name) || null;

    this.#navigate(next, { replaceUrl: value !== null, state: { [QueryDialogSource.#OPENED]: value === null ? this.name : this.#opened } });
  }

  /** Back when `open` added the current entry, so the one before it is the same page without the dialog */
  #leave(): void {
    if (this.#opened === this.name) this.#location.back();
    else this.#navigate(null, { replaceUrl: true });
  }

  #navigate(value: string | null, options: { replaceUrl: boolean; state?: Record<string, unknown> }): void {
    void this.#router.navigate([], { ...options, queryParams: { [this.name]: value }, queryParamsHandling: 'merge', preserveFragment: true });
  }

  /** Starts a navigation when its turn comes, and ends once the router is done with it, or with the one that replaced it */
  #move(start: () => void): Observable<never> {
    return this.#moves.run(() => merge(
      this.#router.events.pipe(filter(QueryDialogSource.#isSettled)),
      defer(() => (start(), EMPTY)),
    ).pipe(take(1))).pipe(ignoreElements());
  }

  static #isSettled(event: Event): boolean {
    return event instanceof NavigationEnd || event instanceof NavigationError || event instanceof NavigationSkipped
      || (event instanceof NavigationCancel
        && event.code !== NavigationCancellationCode.Redirect
        && event.code !== NavigationCancellationCode.SupersededByNewNavigation);
  }
}
