import { formatValue } from './format-value';
import { header } from './header';
import type { PromtextLabels } from './labels';
import { sample } from './sample';

/** One series of a summary: its quantiles, sum and count */
export interface PromtextSummarySeries {
  /** Labels of the series; `quantile` is set by the writer */
  labels?: PromtextLabels;
  /** Pairs of quantile (0 to 1) and observed value */
  quantiles: readonly (readonly [quantile: number, value: number])[];
  /** Sum of all observations */
  sum: number;
  /** Number of observations */
  count: number;
}

/** A summary metric family */
export interface PromtextSummary {
  name: string;
  help: string;
  series: readonly PromtextSummarySeries[];
}

/**
 * A summary metric family: per series one `name{quantile="…"}` sample per quantile, then `name_sum` and `name_count`
 *
 * ```typescript
 * import { summary } from '@telperion/node-utils/promtext';
 *
 * summary({
 *   name: 'http_request_duration_seconds',
 *   help: 'Request duration.',
 *   series: [{ labels: { route: '/rooms' }, quantiles: [[0.5, 0.012], [0.99, 0.2]], sum: 53.1, count: 2040 }],
 * });
 * ```
 *
 * @throws {PromtextNameError} For an invalid metric or label name, or a `quantile` label
 */
export function summary({ name, help, series }: PromtextSummary): string {
  return (
    header(name, 'summary', help) +
    series
      .map(
        ({ labels = {}, quantiles, sum, count }) =>
          quantiles.map(([quantile, value]) => sample(name, value, labels, { quantile: formatValue(quantile) })).join('') +
          sample(`${name}_sum`, sum, labels) +
          sample(`${name}_count`, count, labels),
      )
      .join('')
  );
}
