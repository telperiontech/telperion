import { formatValue } from './format-value';
import { labels, type PromtextLabels } from './labels';
import { PromtextNameError } from './promtext-name-error';

/**
 * One sample line, ending in a newline: `name{labels} value`
 *
 * ```typescript
 * import { sample } from '@telperion/node-utils/promtext';
 *
 * sample('relay_closes_total', 3, { code: 4001 }); // 'relay_closes_total{code="4001"} 3\n'
 * ```
 *
 * @param name Metric name, with its suffix for summaries and histograms (`_sum`, `_count`, `_bucket`)
 * @param value Sample value
 * @param values Labels of the sample
 * @param generated Labels the writer adds after `values` (`le`, `quantile`), see {@link labels}
 * @throws {PromtextNameError} For an invalid metric or label name
 */
export function sample(name: string, value: number, values?: PromtextLabels, generated?: PromtextLabels): string {
  return `${PromtextNameError.metric(name)}${labels(values, generated)} ${formatValue(value)}\n`;
}
