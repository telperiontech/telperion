import { monitorEventLoopDelay } from 'node:perf_hooks';

import { defer, finalize, interval, map, type Observable } from 'rxjs';

/** Options of {@link eventLoopDelay} */
export interface EventLoopDelayOptions<P extends number = number> {
  /**
   * Length of a window in milliseconds; one emission per window
   *
   * @default 10_000
   */
  window?: number;
  /**
   * Sampling interval of the histogram in milliseconds (`monitorEventLoopDelay`'s `resolution`). It is subtracted
   * from every value, so an idle loop reads about 0.
   *
   * @default 10
   */
  resolution?: number;
  /**
   * Percentiles to report, each as `p<percentile>` (`p50`, `p99`, `p99.9`)
   *
   * @default [50, 99]
   */
  percentiles?: readonly P[];
}

/** Event-loop delay over one window, in seconds: the requested percentiles as `p<percentile>`, plus `max` and `mean` */
export type EventLoopDelay<P extends number = 50 | 99> = { readonly [K in P as `p${K}`]: number } & {
  readonly max: number;
  readonly mean: number;
};

/**
 * #### Event Loop Delay
 *
 * The event-loop delay of this process per window, as an Observable. Each subscription enables a
 * `monitorEventLoopDelay` histogram, emits its percentiles, `max` and `mean` (in seconds) at the end of every
 * window and resets it, so each emission covers its own window only; unsubscribing disables the histogram.
 * Values have the sampling resolution subtracted, so an idle loop reads about 0 and a loop blocked for 200 ms
 * shows a `max` of about 0.2.
 *
 * Every subscriber gets a histogram of its own; `share()` or `shareReplay(1)` it to read one in several places.
 *
 * ```typescript
 * import { eventLoopDelay } from '@telperion/node-utils/event-loop';
 *
 * eventLoopDelay({ window: 10_000 }).subscribe(({ p50, p99, max }) => logger.log({ p50, p99, max }));
 *
 * eventLoopDelay({ percentiles: [90, 99.9] }); // emits { p90, 'p99.9', max, mean }
 * ```
 *
 * @param options Window length, sampling resolution and percentiles
 * @returns The delay of each window, emitted when the window ends
 */
export function eventLoopDelay<const P extends number = 50 | 99>({
  window = 10_000,
  resolution = 10,
  percentiles = [50, 99] as readonly number[] as readonly P[],
}: EventLoopDelayOptions<P> = {}): Observable<EventLoopDelay<P>> {
  const seconds = (nanos: number) => Math.max(0, nanos / 1e9 - resolution / 1000);

  return defer(() => {
    const histogram = monitorEventLoopDelay({ resolution });

    histogram.enable();

    return interval(window).pipe(
      map(() => {
        const delay = {
          ...Object.fromEntries(percentiles.map((percentile) => [`p${percentile}`, seconds(histogram.percentile(percentile))])),
          max: seconds(histogram.max),
          mean: seconds(histogram.mean),
        } as EventLoopDelay<P>;

        histogram.reset();

        return delay;
      }),
      finalize(() => histogram.disable()),
    );
  });
}
