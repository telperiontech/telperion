import { header } from './header';
import type { PromtextLabels } from './labels';
import { sample } from './sample';

/** One sample of a counter, gauge or untyped family */
export interface PromtextSample {
  labels?: PromtextLabels;
  value: number;
}

/** A counter, gauge or untyped metric family */
export interface PromtextFamily {
  /** Metric name; counters end in `_total` by convention */
  name: string;
  type: 'counter' | 'gauge' | 'untyped';
  help: string;
  /** The family's samples; a family without samples is written as its HELP and TYPE lines only */
  samples: readonly PromtextSample[];
}

/**
 * A counter, gauge or untyped metric family: its HELP and TYPE lines and its samples. Join families with `''`
 * to get the whole exposition.
 *
 * ```typescript
 * import { CONTENT_TYPE, family, processFamilies } from '@telperion/node-utils/promtext';
 *
 * const body = [
 *   family({ name: 'relay_sockets', type: 'gauge', help: 'Sockets in rooms.', samples: [{ value: sockets }] }),
 *   family({
 *     name: 'relay_closes_total',
 *     type: 'counter',
 *     help: 'Sockets closed, by close code.',
 *     samples: Object.entries(closes).map(([code, value]) => ({ labels: { code }, value })),
 *   }),
 *   processFamilies(),
 * ].join('');
 * ```
 *
 * @throws {PromtextNameError} For an invalid metric or label name
 */
export function family({ name, type, help, samples }: PromtextFamily): string {
  return header(name, type, help) + samples.map(({ labels, value }) => sample(name, value, labels)).join('');
}
