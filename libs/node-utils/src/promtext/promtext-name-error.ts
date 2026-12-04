/**
 * Thrown by the promtext writers for a metric or label name Prometheus would reject, so a typo fails
 * when the metrics are first rendered instead of breaking the whole scrape
 */
export class PromtextNameError extends Error {
  static readonly #METRIC = /^[a-zA-Z_:][a-zA-Z0-9_:]*$/;
  static readonly #LABEL = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

  override readonly name = 'PromtextNameError';

  /**
   * @param kind Whether a metric or a label name is invalid
   * @param invalid The invalid name
   * @param reason Why it is invalid
   */
  constructor(
    readonly kind: 'metric' | 'label',
    readonly invalid: string,
    reason = PromtextNameError.#reason(kind),
  ) {
    super(`Invalid Prometheus ${kind} name ${JSON.stringify(invalid)}: ${reason}`);
  }

  /**
   * Returns a valid metric name (`[a-zA-Z_:][a-zA-Z0-9_:]*`) as it is
   *
   * @throws {PromtextNameError} For any other name
   */
  static metric(name: string): string {
    if (!PromtextNameError.#METRIC.test(name)) throw new PromtextNameError('metric', name);

    return name;
  }

  /**
   * Returns a valid label name (`[a-zA-Z_][a-zA-Z0-9_]*`, not starting with the reserved `__`) as it is
   *
   * @param reserved Names the caller generates itself, such as `le` of histograms and `quantile` of summaries
   * @throws {PromtextNameError} For any other name, or one of `reserved`
   */
  static label(name: string, reserved: readonly string[] = []): string {
    if (!PromtextNameError.#LABEL.test(name) || name.startsWith('__')) throw new PromtextNameError('label', name);

    if (reserved.includes(name)) throw new PromtextNameError('label', name, 'it is set by the writer');

    return name;
  }

  static #reason(kind: 'metric' | 'label'): string {
    return kind === 'metric' ? 'use [a-zA-Z_:][a-zA-Z0-9_:]*' : 'use [a-zA-Z_][a-zA-Z0-9_]*, not starting with __';
  }
}
