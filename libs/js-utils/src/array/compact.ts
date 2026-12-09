import { isTruthy, type Truthy } from '@telperion/js-utils/is-truthy';

/**
 * #### Filters falsy values of the given array
 * * does not modify the original array
 * * Values to be filtered: `[undefined, null, "", 0, false, NaN]`
 * * The result type drops the falsy members of `T` (see {@link Truthy}): `compact([track])` with
 *   `track: MediaStreamTrack | null` is a `MediaStreamTrack[]`
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { compact } from "@telperion/js-utils/array";
 *
 * const arr = [undefined, "", false, 0, 1, "1"];
 * const compacted = compact(arr); // [1, "1"];
 *
 * ```
 *
 * Example as Array Prototype:
 * ```typescript
 * import "@telperion/js-utils/array/proto/compact";
 *
 * const arr = [undefined, "", false, 0, 1, "1"];
 * const compacted = arr.compact(); // [1, "1"];
 * ```
 * * * *
 * @param arrayToCompact array to compact
 * @typeparam T type of array
 * @returns __a	new__ compacted array
 */
export function compact<T = unknown>(arrayToCompact: readonly T[]): Truthy<T>[] {
  // `isTruthy` cannot be a type guard: for `string` its `false` branch would narrow to `never`
  return arrayToCompact.filter(isTruthy) as Truthy<T>[];
}
