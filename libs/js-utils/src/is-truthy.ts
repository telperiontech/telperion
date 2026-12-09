import type { Falsy } from '@telperion/js-utils/is-falsy';

/**
 * `T` without its falsy members, e.g. `Truthy<MediaStreamTrack | null>` is `MediaStreamTrack`.
 *
 * Only literal falsy types are removed: `Truthy<string>` stays `string` (it can still be `''` at runtime),
 * `Truthy<boolean>` is `true`.
 */
export type Truthy<T> = Exclude<T, Falsy>;

/**
 * #### Returns whether the entered value is truthy
 *
 * * * *
 * Example usage:
 * ```typescript
 * import { isTruthy } from "@telperion/js-utils";
 *
 * isTruthy(undefined); // false
 * isTruthy(true); // true
 * isTruthy([]) // true
 *
 * const truthyValues = ["a", undefined, "b", "", "c"].filter(isTruthy); // ["a", "b", "c"]
 * ```
 * Static usage example:
 * ```typescript
 * import "@telperion/js-utils/boolean/static/is-truthy";
 *
 * Boolean.isTruthy(undefined); // false
 * Boolean.isTruthy(true); // true
 * Boolean.isTruthy([]) // true
 *
 * const truthyValues = ["a", undefined, "b", "", "c"].filter(Boolean.isTruthy); // ["a", "b", "c"]
 * ```
 * * * *
 * Not a type guard: TypeScript would narrow the `false` branch of a `string` or `number` to `never`.
 * Use `compact` from `@telperion/js-utils/array` to filter an array with the narrowed type.
 *
 * @param value value to be checked
 */
export function isTruthy(value: unknown): boolean {
  return !!value;
}
