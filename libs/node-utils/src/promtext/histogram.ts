import { formatValue } from './format-value';
import { header } from './header';
import type { PromtextLabels } from './labels';
import { sample } from './sample';

/** One series of a histogram: its cumulative buckets, sum and count */
export interface PromtextHistogramSeries {
  /** Labels of the series; `le` is set by the writer */
  labels?: PromtextLabels;
  /**
   * Pairs of upper bound and the cumulative number of observations up to it, in ascending order. The `+Inf` bucket
   * is added with `count` unless the last bound is `Infinity`.
   */
  buckets: readonly (readonly [le: number, count: number])[];
  /** Sum of all observations */
  sum: number;
  /** Number of observations */
  count: number;
}

/** A histogram metric family */
export interface PromtextHistogram {
  name: string;
  help: string;
  series: readonly PromtextHistogramSeries[];
}

/**
 * A histogram metric family: per series one `name_bucket{le="…"}` sample per bucket (ending with `le="+Inf"`),
 * then `name_sum` and `name_count`
 *
 * ```typescript
 * import { histogram } from '@telperion/node-utils/promtext';
 *
 * histogram({
 *   name: 'relay_frame_bytes',
 *   help: 'Size of received frames.',
 *   series: [{ buckets: [[256, 120], [1024, 180], [4096, 182]], sum: 61_440, count: 183 }],
 * });
 * ```
 *
 * @throws {PromtextNameError} For an invalid metric or label name, or an `le` label
 */
export function histogram({ name, help, series }: PromtextHistogram): string {
  return (
    header(name, 'histogram', help) +
    series
      .map(
        ({ labels = {}, buckets, sum, count }) =>
          [...buckets, ...(buckets.at(-1)?.[0] === Infinity ? [] : [[Infinity, count] as const])]
            .map(([le, cumulative]) => sample(`${name}_bucket`, cumulative, labels, { le: formatValue(le) }))
            .join('') +
          sample(`${name}_sum`, sum, labels) +
          sample(`${name}_count`, count, labels),
      )
      .join('')
  );
}
