import { cond } from '@telperion/js-utils/cond';

/**
 * The bounds of a key range as plain data, e.g. to send it in a message (an `IDBKeyRange` cannot be
 * cloned). A missing bound is open-ended: no bounds at all mean every key.
 */
export interface IndexedDbKeyBounds {
  lower?: IDBValidKey;
  upper?: IDBValidKey;
  /** Whether `lower` itself is left out */
  lowerOpen: boolean;
  /** Whether `upper` itself is left out */
  upperOpen: boolean;
}

/**
 * Which records a read, count or delete covers: one key, a range of keys, or every record (`undefined`)
 *
 * @template K - Key type
 */
export type IndexedDbQuery<K extends IDBValidKey = IDBValidKey> = K | IDBKeyRange | undefined;

/**
 * Key ranges for compound (array) keys, and between `IDBKeyRange` and plain {@link IndexedDbKeyBounds}.
 *
 * Uses the global `IDBKeyRange`, which every window and worker with IndexedDB has.
 *
 * ```ts
 * import { KeyRange } from '@telperion/dom-utils/indexed-db';
 *
 * // Every chunk of one video, with keys like ['video-1', 0], ['video-1', 1], …
 * const chunks = await db.store('chunks').count(KeyRange.prefix(['video-1']));
 * ```
 */
export class KeyRange {
  /**
   * Every array key that starts with the items of `prefix`, e.g. `['video-1']` covers `['video-1', 0]`
   * and `['video-1', 'meta']`. The item after the prefix must not be an array itself.
   *
   * @param prefix The first items of the keys
   */
  static prefix(prefix: readonly IDBValidKey[]): IDBKeyRange {
    // An array sorts after every other kind of key, so `[...prefix, []]` comes after `[...prefix, anything]`
    return IDBKeyRange.bound([...prefix], [...prefix, []]);
  }

  /**
   * Whether a query is a key range rather than a key
   *
   * @param query A key or a key range
   */
  static isRange(query: IndexedDbQuery): query is IDBKeyRange {
    // Duck-typed, so ranges of any implementation (e.g. a test's fake IndexedDB) are recognised
    return typeof query === 'object' && query !== null && 'lowerOpen' in query;
  }

  /**
   * The bounds of a query as plain data: one key is a range from the key to itself
   *
   * @param query A key, a key range, or `undefined` for every key
   */
  static bounds(query: IndexedDbQuery): IndexedDbKeyBounds {
    const range: Partial<IDBKeyRange> = KeyRange.isRange(query) ? query : { lower: query, upper: query };

    return { lower: range.lower, upper: range.upper, lowerOpen: range.lowerOpen ?? false, upperOpen: range.upperOpen ?? false };
  }

  /**
   * A key range from plain bounds, `null` (every key) when there are none
   *
   * @param bounds The bounds, e.g. from an {@link IndexedDbChange}
   */
  static fromBounds({ lower, upper, lowerOpen, upperOpen }: IndexedDbKeyBounds): IDBKeyRange | null {
    return cond(
      [lower !== undefined && upper !== undefined, () => IDBKeyRange.bound(lower!, upper!, lowerOpen, upperOpen)],
      [lower !== undefined, () => IDBKeyRange.lowerBound(lower!, lowerOpen)],
      [upper !== undefined, () => IDBKeyRange.upperBound(upper!, upperOpen)],
      [true, null],
    );
  }
}
