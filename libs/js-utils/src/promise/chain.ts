/**
 * #### Chain
 *
 * Runs steps one after another, each receiving the value the previous step resolved with: a fold over
 * (a)synchronous steps. The first step receives `seed`, and the result is the last step's value, or `seed`
 * when there are no steps. A step that throws or rejects stops the chain, and later steps never run.
 *
 * * * *
 * Example:
 * ```typescript
 * import { chain } from "@telperion/js-utils/promise";
 *
 * // Each step gets the previous value; sync and async steps mix
 * const total = await chain([(n) => n + 1, async (n) => n * 2], 1); // 4
 *
 * // Without a seed, the steps run in order and the first one receives null
 * const lastResult = await chain([() => saveDraft(), () => publish()]);
 * ```
 *
 * Static Example:
 * ```typescript
 * import "@telperion/js-utils/promise/static/chain";
 *
 * const total = await Promise.chain([(n) => n + 1, async (n) => n * 2], 1);
 * ```
 * * * *
 * @param steps The steps in the order they should run; each receives the previous step's value
 * @param seed The value the first step receives, and the result when there are no steps
 * @returns A promise of the last step's value
 */
export function chain<T>(steps: readonly ((previous: T) => T | Promise<T>)[], seed: T): Promise<T>;
/**
 * Chains promises in a sequential order
 *
 * @param promises The promise returning functions array in the order they should be executed
 * @returns A promise that resolves when all the promises in the array are resolved. The promise resolves with the value of the last promise in the array
 */
export function chain<T>(promises: readonly (() => Promise<T>)[]): Promise<T>;
export function chain<T>(steps: readonly ((previous: T) => T | Promise<T>)[], seed: T = null!): Promise<T> {
  return steps.reduce<Promise<T>>((previous, step) => previous.then(step), Promise.resolve(seed));
}
