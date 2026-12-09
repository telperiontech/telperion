import { compact as objCompact } from '@telperion/js-utils/object/compact';
import { compact as arrCompact } from '@telperion/js-utils/array/compact';
import type { Truthy } from '@telperion/js-utils/is-truthy';

export function compact<T = unknown>(array: readonly T[]): Truthy<T>[];
export function compact<T extends Object>(object: T): Partial<T>;
/**
 * #### Compact
 *
 * Filters falsy values of the given array (the result type drops the falsy members, see {@link Truthy})
 * Removes `null` and `undefined` values and their keys from an object
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { compact } from "@telperion/js-utils";
 *
 * const arr = [undefined, "", false, 0, 1, "1"];
 * const compacted = compact(arr); // [1, "1"];
 *
 * const object = {
 *  x: null,
 *  y: undefined,
 *  z: 20
 * };
 *
 * const compacted = compact(object); // {z: 20}
 * ```
 * * * *
 * @param arrayOrObject Array or Object to compact
 */
export function compact<T extends (readonly unknown[] | Object)>(arrayOrObject: T): T extends ReadonlyArray<infer U> ? Truthy<U>[] : Partial<T> {
  if (arrayOrObject instanceof Array) {
    return arrCompact(arrayOrObject) as never;
  }

  if (arrayOrObject instanceof Object) {
    return objCompact(arrayOrObject) as never;
  }

  throw new TypeError('Value is not object nor array');
}

