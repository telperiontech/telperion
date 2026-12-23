import { signal } from '@lit-labs/signals';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { defer, finalize, from, type Observable, type ObservableInput, Subscription } from 'rxjs';

/**
 * Follows an Observable or an async iterable while its element is connected, and holds the latest value as a
 * signal: the edge where values from outside enter an element's signals.
 *
 * ```ts
 * class PlotElement extends SignalLitElement {
 *   readonly #size = new ObserveController(this, signal => elementSize(this, { signal }), { width: 0, height: 0 });
 *   readonly #ratio = computed(() => this.#size.get().width / this.#size.get().height);
 * }
 * ```
 *
 * - `source` runs on every connect, after the render root is there. The signal it gets aborts when the element
 *   disconnects or the source ends.
 * - The last value stays after a disconnect, an end or an error, and until the next connect brings a new one.
 * - An error of the source is reported as uncaught, as RxJS does for a subscription without an error handler;
 *   handle it in the source (`catchError`).
 *
 * @template T The values of the source
 */
export class ObserveController<T> implements ReactiveController {
  readonly #latest;
  readonly #values$: Observable<T>;
  #subscription = Subscription.EMPTY;

  /**
   * @param host The element
   * @param source Creates the source for one connection; an async iterable must end once the signal aborts
   * @param initial The value until the source gives one
   */
  constructor(host: ReactiveControllerHost, source: (signal: AbortSignal) => ObservableInput<T>, initial: T) {
    this.#latest = signal(initial);
    this.#values$ = defer(() => {
      const connection = new AbortController();

      return from(source(connection.signal)).pipe(finalize(() => connection.abort()));
    });
    host.addController(this);
  }

  /** The latest value; tracked where signals are (`render` of a `SignalLitElement`, `computed`, `updateEffect`) */
  get(): T {
    return this.#latest.get();
  }

  hostConnected(): void {
    this.#subscription = this.#values$.subscribe(value => this.#latest.set(value));
  }

  hostDisconnected(): void {
    this.#subscription.unsubscribe();
  }
}
