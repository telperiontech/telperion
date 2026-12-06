/**
 * #### Async Map
 *
 * Maps an array, or a promise of an array, with a mapper that may return a value or a promise
 *
 * The array is awaited once, then every item goes through the mapper in parallel and the results
 * are awaited together, so a plain array and a synchronous mapper take the same path as a promised
 * array and an async mapper. The mapper's `array` argument is the resolved array.
 *
 * * * *
 * Example:
 * ```typescript
 * import { asyncMap } from "@telperion/js-utils/array";
 *
 * const array = [1, 2, 3];
 *
 * const result = await asyncMap(array, async value => await addOneAfterASecond(value));
 * // [2, 3, 4]
 * ```
 *
 * Example with a promised array and a synchronous mapper:
 * ```typescript
 * import { asyncMap } from "@telperion/js-utils/array";
 *
 * const names = await asyncMap(fetchUsers(), user => user.name);
 * // same as (await fetchUsers()).map(user => user.name)
 * ```
 *
 * Example as Array Prototype:
 * ```typescript
 * import "@telperion/js-utils/array/proto/async-map";
 *
 * const array = [1, 2, 3];
 *
 * const result = await array.asyncMap(async value => await addOneAfterASecond(value));
 * // [2, 3, 4]
 * ```
 * * * *
 * @param array Array to map, or a promise of it
 * @param mapper Callback to map each item, returning the mapped value or a promise of it
 * @return A promise of the mapped array
 */
export async function asyncMap<T, U>(
  array: T[] | Promise<T[]>,
  mapper: (value: T, index: number, array: T[]) => U | Promise<U>,
): Promise<U[]> {
  return await Promise.all((await array).map(mapper));
}
