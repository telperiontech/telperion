import { chunk } from '@telperion/js-utils/array/chunk';

declare global {
  export interface Array<T> {
    /**
     * #### Chunk
     *
     * Splits the array into lists of at most `size` items, in order; the last one holds what is left
     *
     * * * *
     * Example:
     * ```typescript
     * import "@telperion/js-utils/array/proto/chunk";
     *
     * [1, 2, 3, 4, 5].chunk(2); // [[1, 2], [3, 4], [5]]
     * ```
     * * * *
     * @param size The most items per list, a whole number from 1
     * @return New array of the lists
     * @throws {RangeError} When `size` is not a whole number from 1
     */
    chunk(size: number): T[][];
  }
}

Array.prototype.chunk = function<T>(this: T[], size: number): T[][] {
  return chunk(this, size);
};
