import { quote } from './escape';
import { PromtextNameError } from './promtext-name-error';

/** Labels of a sample: name to value. Keep the values bounded: every distinct set is a series of its own. */
export type PromtextLabels = Readonly<Record<string, string | number | boolean>>;

/**
 * Renders labels as `{a="x",b="y"}`, or `''` without any. Values are escaped (see {@link quote}).
 *
 * ```typescript
 * import { labels } from '@telperion/node-utils/promtext';
 *
 * labels({ code: 4001, result: 'ok' }); // '{code="4001",result="ok"}'
 * labels({ route: '/rooms' }, { le: '+Inf' }); // '{route="/rooms",le="+Inf"}'
 * ```
 *
 * @param values The caller's labels
 * @param generated Labels the writer adds after them, such as `le` of histogram buckets and `quantile` of summaries;
 *   `values` must not contain their names
 * @throws {PromtextNameError} For an invalid label name, or one of `values` named like a generated label
 */
export function labels(values: PromtextLabels = {}, generated: PromtextLabels = {}): string {
  const reserved = Object.keys(generated);
  const pairs = [
    ...Object.entries(values).map(([name, value]) => [PromtextNameError.label(name, reserved), value] as const),
    ...Object.entries(generated).map(([name, value]) => [PromtextNameError.label(name), value] as const),
  ].map(([name, value]) => `${name}=${quote(String(value))}`);

  return pairs.length > 0 ? `{${pairs.join(',')}}` : '';
}
