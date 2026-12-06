import { asyncMap } from '@telperion/js-utils/array/async-map';

declare global {
  export interface Array<T> {
    /**
     * #### Async Map
     *
     * Maps an array with a mapper that may return a value or a promise
     *
     * * * *
     * Example:
     * ```typescript
     * import "@telperion/js-utils/array/proto/async-map";
     *
     * const array = [1, 2, 3];
     *
     * const mapped = await array.asyncMap(async value => await addOneAfterASecond(value)); // [2, 3, 4]
     * const doubled = await array.asyncMap(value => value * 2); // [2, 4, 6]
     * ```
     * * * *
     * @param callbackFn Callback to map each item, returning the mapped value or a promise of it
     * @return A promise of the mapped array
     */
    asyncMap<U>(callbackFn: (value: T, index: number, array: T[]) => U | Promise<U>): Promise<U[]>;
  }
}

Array.prototype.asyncMap = async function<T, U>(this: T[], callbackFn: (value: T, index: number, array: T[]) => U | Promise<U>): Promise<U[]> {
  return await asyncMap(this, callbackFn);
};
