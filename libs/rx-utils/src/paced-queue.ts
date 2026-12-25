import { asyncScheduler, defer, map, type Observable, of, scan, type SchedulerLike, switchMap, take, timer } from 'rxjs';

import { fromMaybeAsync, type MaybeAsync } from './from-maybe-async';
import { SerialQueue } from './serial-queue';

/**
 * Options of {@link PacedQueue}
 */
export interface PacedQueueOptions {
  /**
   * The scheduler of the timers
   *
   * @default asyncScheduler
   */
  scheduler?: SchedulerLike;
}

/** What is left of a cost, from a moment on, and the rate it is worked off at from then on */
interface PacedCost {
  readonly left: number;
  readonly rate: number;
  readonly since: number;
}

/**
 * One line that all callers share and that moves at a rate: each `take(cost)` gets its turn after everyone who asked
 * before, and passes once the line has had the time for its cost. The unit is yours: bytes, requests, messages.
 *
 * The rate is in units per second, a fixed number, a promise or an Observable of the current rate and its changes:
 *
 * - `Infinity` sets no timer: a turn passes as soon as it comes.
 * - `0` pauses the line until the rate changes. Only a cost of `0` still passes.
 * - A change counts at once, also for the cost that is being waited for: what is left of it goes at the new rate.
 *
 * The rate is subscribed anew for each turn, so an Observable has to emit the current rate on subscribe, as a
 * `BehaviorSubject` or `shareReplay(1)` does.
 *
 * The wait comes before the turn passes, and an idle line saves nothing up: there are no bursts. Timers that fire late
 * make the line slower than the rate, never faster. Browsers let timers of a hidden tab fire about once a second, so
 * small costs go far below the rate there.
 *
 * @example
 * ```ts
 * import { PacedQueue } from '@telperion/rx-utils/paced-queue';
 *
 * // All uploads together send at most 1 MB per second
 * const line = new PacedQueue(1_000_000);
 *
 * chunks$.pipe(concatMap((chunk) => line.take(chunk.length).pipe(switchMap(() => send(chunk))))).subscribe();
 * ```
 */
export class PacedQueue {
  /** The longest a timer can wait: the platform fires a longer one at once */
  static readonly #LONGEST = 2 ** 31 - 1;

  /** Emits after `time` milliseconds, however long; at once, without a timer, when there is nothing to wait for */
  static #after(time: number, scheduler: SchedulerLike): Observable<unknown> {
    return time > 0
      ? timer(Math.min(time, PacedQueue.#LONGEST), scheduler).pipe(switchMap(() => PacedQueue.#after(time - PacedQueue.#LONGEST, scheduler)))
      : of(null);
  }

  readonly #line = new SerialQueue();
  readonly #rate$: Observable<number>;
  readonly #scheduler: SchedulerLike;

  /**
   * @param rate Units per second, 0 or more: a number, a promise, or an Observable that emits the current rate on
   * subscribe and then its changes
   * @param options The scheduler of the timers
   */
  constructor(rate: MaybeAsync<number>, { scheduler = asyncScheduler }: PacedQueueOptions = {}) {
    this.#rate$ = fromMaybeAsync(rate);
    this.#scheduler = scheduler;
  }

  /**
   * Waits in line and then for the time `cost` takes at the rate; emits once and completes.
   *
   * - Every subscription takes a place of its own. Nothing is queued before it.
   * - Unsubscribing leaves the line, also in the middle of the wait, and the next one starts.
   * - An error of the rate goes to the subscriber whose turn it is; the line moves on.
   *
   * @param cost The units to pay, 0 or more
   * @returns A cold Observable that emits when the turn has passed
   */
  take(cost: number): Observable<void> {
    return this.#line.run(() => this.#paid(cost));
  }

  #paid(cost: number): Observable<void> {
    const scheduler = this.#scheduler;

    return defer(() =>
      this.#rate$.pipe(
        scan<number, PacedCost>(
          ({ left, rate, since }, next) => {
            const now = scheduler.now();

            return { left: left - (rate * (now - since)) / 1_000, rate: next, since: now };
          },
          { left: cost, rate: 0, since: scheduler.now() },
        ),
        switchMap(({ left, rate }) => PacedQueue.#after((left / rate) * 1_000, scheduler)),
        take(1),
        map(() => undefined),
      ),
    );
  }
}
