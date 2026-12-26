/**
 * #### Chunk
 *
 * Splits an array into lists of at most `size` items, in order; the last one holds what is left. For work that takes
 * a limited number of items at a time, such as the ids of one request. The given array stays as it is.
 *
 * * * *
 * Example:
 * ```typescript
 * import { chunk } from "@telperion/js-utils/array";
 *
 * chunk([1, 2, 3, 4, 5], 2); // [[1, 2], [3, 4], [5]]
 * chunk([], 2); // []
 * ```
 *
 * Prototype Example:
 * ```typescript
 * import "@telperion/js-utils/array/proto/chunk";
 *
 * [1, 2, 3, 4, 5].chunk(2); // [[1, 2], [3, 4], [5]]
 * ```
 * * * *
 * @param array Array to split
 * @param size The most items per list, a whole number from 1
 * @return New array of the lists
 * @throws {RangeError} When `size` is not a whole number from 1
 */
export function chunk<T>(array: readonly T[], size: number): T[][] {
  if (!Number.isSafeInteger(size) || size < 1) {
    throw new RangeError(`The size of a chunk must be a whole number from 1, not ${size}`);
  }

  return Array.from({ length: Math.ceil(array.length / size) }, (_, index) => array.slice(index * size, (index + 1) * size));
}
