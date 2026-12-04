import { escapeHelp } from './escape';
import { PromtextNameError } from './promtext-name-error';

/** Type of a metric family, as its `# TYPE` line names it */
export type PromtextType = 'counter' | 'gauge' | 'summary' | 'histogram' | 'untyped';

/**
 * The `# HELP` and `# TYPE` lines of a metric family, each ending in a newline. The help text is escaped.
 *
 * @param name Metric name
 * @param type Metric type
 * @param help What the metric counts or measures
 * @throws {PromtextNameError} For an invalid metric name
 */
export function header(name: string, type: PromtextType, help: string): string {
  const metric = PromtextNameError.metric(name);

  return `# HELP ${metric} ${escapeHelp(help)}\n# TYPE ${metric} ${type}\n`;
}
